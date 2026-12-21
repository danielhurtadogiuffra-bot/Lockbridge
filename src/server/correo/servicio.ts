import type { ProveedorCorreo } from "../../integrations/correo";
import {
  CATALOGO_PLANTILLAS,
  PREFERENCIAS_CORREO_POR_DEFECTO,
  ErrorCorreo,
  esPlantillaObligatoria,
  normalizarUrlBase,
  obtenerDatosEjemploPlantilla,
  obtenerDefinicionPlantilla,
  permiteEnviarSegunPreferencia,
  redactarTokenEnTexto,
  validarCorreoDestino,
  validarPlantillaCorreo,
  validarPreferenciasInput,
  type EnvioCorreoDTO,
  type MapaDatosPlantilla,
  type PanelCorreosRespuesta,
  type PlantillaCorreoCodigo,
  type PreferenciasCorreoDTO,
  type ResumenPlantillaCorreoDTO,
} from "../../lib/correo";
import { renderizarCorreo } from "../../lib/correo/plantillas";
import { esErrorClaveDuplicadaCorreo } from "./repositorio-prisma";
import type { ActorCorreo, EnvioCorreoDb, RepositorioCorreo } from "./types";

export interface DependenciasServicioCorreo {
  repositorio: RepositorioCorreo;
  proveedor: ProveedorCorreo;
  remitente: string;
  urlBasePorDefecto?: string;
  ahora?: () => Date;
}

export interface EntradaEnviarPlantilla<K extends PlantillaCorreoCodigo> {
  plantilla: K;
  destinatario: string;
  datos: MapaDatosPlantilla[K];
  urlBase?: string;
  claveIdempotencia?: string | null;
  participeId?: string | null;
  usuarioId?: string | null;
  fondoId?: string | null;
  esPrueba?: boolean;
  actor?: ActorCorreo | null;
  ipAddress?: string | null;
}

export interface ResultadoEnviarPlantilla {
  estado: "ENVIADO" | "FALLIDO" | "OMITIDO" | "DUPLICADO";
  envioId: string | null;
  proveedor: "SIMULADO" | "RESEND";
  error: string | null;
}

function exigirRolBackoffice(actor: ActorCorreo | null | undefined): ActorCorreo {
  if (!actor) {
    throw new ErrorCorreo("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  if (actor.rol !== "ADMIN" && actor.rol !== "BACKOFFICE") {
    throw new ErrorCorreo(
      "Solo el equipo de Backoffice o Administración puede gestionar correos.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function mapearEnvioDto(fila: EnvioCorreoDb): EnvioCorreoDTO {
  const def = obtenerDefinicionPlantilla(fila.plantilla);
  return {
    id: fila.id,
    plantilla: fila.plantilla,
    plantillaTitulo: def.titulo,
    destinatario: fila.destinatario,
    asunto: fila.asunto,
    proveedor: fila.proveedor,
    estado: fila.estado,
    esPrueba: fila.esPrueba,
    errorDetalle: fila.errorDetalle,
    enviadoEn: fila.enviadoEn ? fila.enviadoEn.toISOString() : null,
    abiertoEn: fila.abiertoEn ? fila.abiertoEn.toISOString() : null,
    createdAt: fila.createdAt.toISOString(),
    tieneHtml: Boolean(fila.html),
  };
}

function sanitizarContenidoPersistido(
  plantilla: PlantillaCorreoCodigo,
  html: string,
  texto: string,
): { html: string; texto: string } {
  if (plantilla === "INVITACION_USUARIO") {
    return {
      html: redactarTokenEnTexto(html),
      texto: redactarTokenEnTexto(texto),
    };
  }
  return { html, texto };
}

export function crearServicioCorreo(deps: DependenciasServicioCorreo) {
  const ahora = deps.ahora ?? (() => new Date());
  const urlBaseFallback = normalizarUrlBase(
    deps.urlBasePorDefecto ?? process.env.BETTER_AUTH_URL ?? "https://app.lockbridge.pe",
  );

  async function enviarCorreoPlantilla<K extends PlantillaCorreoCodigo>(
    entrada: EntradaEnviarPlantilla<K>,
  ): Promise<ResultadoEnviarPlantilla> {
    const destinatario = validarCorreoDestino(entrada.destinatario);
    const esPrueba = Boolean(entrada.esPrueba);
    const clave = esPrueba ? null : (entrada.claveIdempotencia ?? null);
    const urlBase = normalizarUrlBase(entrada.urlBase ?? urlBaseFallback);

    if (clave) {
      const existente = await deps.repositorio.buscarEnvioPorClaveIdempotencia(clave);
      if (existente) {
        return {
          estado: "DUPLICADO",
          envioId: existente.id,
          proveedor: existente.proveedor,
          error: null,
        };
      }
    }

    const render = renderizarCorreo(entrada.plantilla, entrada.datos, {
      urlBase,
      usarLogoDataUri: false,
    });
    const persistido = sanitizarContenidoPersistido(entrada.plantilla, render.html, render.texto);
    const momento = ahora();

    if (!esPrueba && !esPlantillaObligatoria(entrada.plantilla)) {
      const estadoReglas = await deps.repositorio.obtenerEstadoReglasDesdeAuditoria();
      const reglaActiva = estadoReglas[entrada.plantilla] !== false;
      if (!reglaActiva) {
        const omitido = await registrarEnvioSeguro({
          plantilla: entrada.plantilla,
          destinatario,
          asunto: render.asunto,
          proveedor: deps.proveedor.tipo,
          estado: "OMITIDO",
          claveIdempotencia: clave,
          esPrueba: false,
          participeId: entrada.participeId ?? null,
          usuarioId: entrada.usuarioId ?? null,
          fondoId: entrada.fondoId ?? null,
          proveedorMensajeId: null,
          html: null,
          texto: null,
          errorDetalle: "Regla pausada desde Backoffice.",
          enviadoEn: null,
        });
        if (!omitido) {
          return {
            estado: "DUPLICADO",
            envioId: null,
            proveedor: deps.proveedor.tipo,
            error: null,
          };
        }
        await deps.repositorio.registrarAuditoria({
          actorId: entrada.actor?.id ?? null,
          actorEmail: entrada.actor?.email ?? null,
          action: "CORREO_OMITIDO",
          entityType: "envio_correo",
          entityId: omitido.id,
          metadata: {
            plantilla: entrada.plantilla,
            motivo: "regla_pausada",
            claveIdempotencia: clave,
          },
          ipAddress: entrada.ipAddress ?? null,
        });
        return {
          estado: "OMITIDO",
          envioId: omitido.id,
          proveedor: deps.proveedor.tipo,
          error: "Regla pausada desde Backoffice.",
        };
      }

      if (entrada.participeId) {
        const preferencias = await deps.repositorio.obtenerPreferenciasPorParticipeId(
          entrada.participeId,
        );
        if (!permiteEnviarSegunPreferencia(entrada.plantilla, preferencias)) {
          const omitido = await registrarEnvioSeguro({
            plantilla: entrada.plantilla,
            destinatario,
            asunto: render.asunto,
            proveedor: deps.proveedor.tipo,
            estado: "OMITIDO",
            claveIdempotencia: clave,
            esPrueba: false,
            participeId: entrada.participeId,
            usuarioId: entrada.usuarioId ?? null,
            fondoId: entrada.fondoId ?? null,
            proveedorMensajeId: null,
            html: null,
            texto: null,
            errorDetalle: "Omitido según preferencias del partícipe.",
            enviadoEn: null,
          });
          if (!omitido) {
            return {
              estado: "DUPLICADO",
              envioId: null,
              proveedor: deps.proveedor.tipo,
              error: null,
            };
          }
          await deps.repositorio.registrarAuditoria({
            actorId: entrada.actor?.id ?? null,
            actorEmail: entrada.actor?.email ?? null,
            action: "CORREO_OMITIDO",
            entityType: "envio_correo",
            entityId: omitido.id,
            metadata: {
              plantilla: entrada.plantilla,
              motivo: "preferencia_participe",
              participeId: entrada.participeId,
              claveIdempotencia: clave,
            },
            ipAddress: entrada.ipAddress ?? null,
          });
          return {
            estado: "OMITIDO",
            envioId: omitido.id,
            proveedor: deps.proveedor.tipo,
            error: "Omitido según preferencias del partícipe.",
          };
        }
      }
    }

    const resultado = await deps.proveedor.enviar({
      para: destinatario,
      asunto: esPrueba ? `[Prueba] ${render.asunto}` : render.asunto,
      html: render.html,
      texto: render.texto,
      remitente: deps.remitente,
      etiqueta: entrada.plantilla,
      idempotencia: clave ?? undefined,
    });

    if (resultado.ok) {
      const registro = await registrarEnvioSeguro({
        plantilla: entrada.plantilla,
        destinatario,
        asunto: esPrueba ? `[Prueba] ${render.asunto}` : render.asunto,
        proveedor: resultado.proveedor,
        estado: "ENVIADO",
        claveIdempotencia: clave,
        esPrueba,
        participeId: entrada.participeId ?? null,
        usuarioId: entrada.usuarioId ?? null,
        fondoId: entrada.fondoId ?? null,
        proveedorMensajeId: resultado.mensajeId,
        html: persistido.html,
        texto: persistido.texto,
        errorDetalle: null,
        enviadoEn: momento,
      });

      if (!registro) {
        return { estado: "DUPLICADO", envioId: null, proveedor: resultado.proveedor, error: null };
      }

      await deps.repositorio.registrarAuditoria({
        actorId: entrada.actor?.id ?? null,
        actorEmail: entrada.actor?.email ?? null,
        action: esPrueba ? "CORREO_PRUEBA_ENVIADO" : "CORREO_ENVIADO",
        entityType: "envio_correo",
        entityId: registro.id,
        metadata: {
          plantilla: entrada.plantilla,
          proveedor: resultado.proveedor,
          esPrueba,
          participeId: entrada.participeId ?? null,
          fondoId: entrada.fondoId ?? null,
          claveIdempotencia: clave,
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      return {
        estado: "ENVIADO",
        envioId: registro.id,
        proveedor: resultado.proveedor,
        error: null,
      };
    }

    // No guardamos claveIdempotencia en fallos para permitir reintento en la siguiente corrida.
    const fallo = await deps.repositorio.crearEnvio({
      plantilla: entrada.plantilla,
      destinatario,
      asunto: esPrueba ? `[Prueba] ${render.asunto}` : render.asunto,
      proveedor: resultado.proveedor,
      estado: "FALLIDO",
      claveIdempotencia: null,
      esPrueba,
      participeId: entrada.participeId ?? null,
      usuarioId: entrada.usuarioId ?? null,
      fondoId: entrada.fondoId ?? null,
      proveedorMensajeId: null,
      html: persistido.html,
      texto: persistido.texto,
      errorDetalle: resultado.error,
      enviadoEn: null,
    });

    await deps.repositorio.registrarAuditoria({
      actorId: entrada.actor?.id ?? null,
      actorEmail: entrada.actor?.email ?? null,
      action: "CORREO_FALLIDO",
      entityType: "envio_correo",
      entityId: fallo.id,
      metadata: {
        plantilla: entrada.plantilla,
        proveedor: resultado.proveedor,
        esPrueba,
        claveIdempotencia: clave,
        error: resultado.error,
      },
      ipAddress: entrada.ipAddress ?? null,
    });

    return {
      estado: "FALLIDO",
      envioId: fallo.id,
      proveedor: resultado.proveedor,
      error: resultado.error,
    };
  }

  async function registrarEnvioSeguro(
    input: Parameters<RepositorioCorreo["crearEnvio"]>[0],
  ): Promise<EnvioCorreoDb | null> {
    try {
      return await deps.repositorio.crearEnvio(input);
    } catch (error) {
      if (input.claveIdempotencia && esErrorClaveDuplicadaCorreo(error)) {
        return null;
      }
      throw error;
    }
  }

  async function enviarCorreoPrueba(entrada: {
    actor: ActorCorreo;
    plantilla: PlantillaCorreoCodigo;
    destinatario: string;
    urlBase?: string;
    ipAddress?: string | null;
  }): Promise<ResultadoEnviarPlantilla> {
    const actor = exigirRolBackoffice(entrada.actor);
    const plantilla = validarPlantillaCorreo(entrada.plantilla);
    const urlBase = normalizarUrlBase(entrada.urlBase ?? urlBaseFallback);
    const datos = obtenerDatosEjemploPlantilla(plantilla, urlBase);

    return enviarCorreoPlantilla({
      plantilla,
      destinatario: entrada.destinatario,
      datos,
      urlBase,
      esPrueba: true,
      actor,
      ipAddress: entrada.ipAddress ?? null,
    });
  }

  function obtenerVistaPreviaPlantilla(plantilla: PlantillaCorreoCodigo, urlBase?: string) {
    const validada = validarPlantillaCorreo(plantilla);
    const base = normalizarUrlBase(urlBase ?? urlBaseFallback);
    const datos = obtenerDatosEjemploPlantilla(validada, base);
    const render = renderizarCorreo(validada, datos, {
      urlBase: base,
      usarLogoDataUri: true,
    });
    const def = obtenerDefinicionPlantilla(validada);
    return {
      plantilla: validada,
      titulo: def.titulo,
      asunto: render.asunto,
      html: render.html,
      texto: render.texto,
    };
  }

  async function obtenerPanelCorreos(actor: ActorCorreo): Promise<PanelCorreosRespuesta> {
    exigirRolBackoffice(actor);
    const [resumenes, recientes, estadoReglas] = await Promise.all([
      deps.repositorio.listarTodosLosEnviosResumen(),
      deps.repositorio.listarEnviosRecientes(50),
      deps.repositorio.obtenerEstadoReglasDesdeAuditoria(),
    ]);

    const statsPorPlantilla = new Map<
      PlantillaCorreoCodigo,
      { enviados: number; abiertos: number; ultimoEnvioEn: Date | null }
    >();
    let totalEnviados = 0;
    let totalAbiertos = 0;

    for (const fila of resumenes) {
      if (fila.estado !== "ENVIADO") continue;
      const actual = statsPorPlantilla.get(fila.plantilla) ?? {
        enviados: 0,
        abiertos: 0,
        ultimoEnvioEn: null,
      };
      actual.enviados += 1;
      totalEnviados += 1;
      if (fila.abiertoEn) {
        actual.abiertos += 1;
        totalAbiertos += 1;
      }
      if (
        fila.enviadoEn &&
        (!actual.ultimoEnvioEn || fila.enviadoEn.getTime() > actual.ultimoEnvioEn.getTime())
      ) {
        actual.ultimoEnvioEn = fila.enviadoEn;
      }
      statsPorPlantilla.set(fila.plantilla, actual);
    }

    const plantillas: ResumenPlantillaCorreoDTO[] = CATALOGO_PLANTILLAS.map((def) => {
      const stats = statsPorPlantilla.get(def.codigo) ?? {
        enviados: 0,
        abiertos: 0,
        ultimoEnvioEn: null,
      };
      const activa = def.obligatoria ? true : estadoReglas[def.codigo] !== false;
      const tasaAperturaPct =
        stats.enviados > 0 ? Math.round((stats.abiertos / stats.enviados) * 100) : null;
      return {
        codigo: def.codigo,
        titulo: def.titulo,
        frecuencia: def.frecuencia,
        descripcion: def.descripcion,
        obligatoria: def.obligatoria,
        activa,
        ultimoEnvioEn: stats.ultimoEnvioEn ? stats.ultimoEnvioEn.toISOString() : null,
        enviados: stats.enviados,
        abiertos: stats.abiertos,
        tasaAperturaPct,
      };
    });

    return {
      proveedorActivo: deps.proveedor.tipo,
      remitente: deps.remitente,
      plantillas,
      enviosRecientes: recientes.map(mapearEnvioDto),
      totalEnviados,
      totalAbiertos,
      tasaAperturaGlobalPct:
        totalEnviados > 0 ? Math.round((totalAbiertos / totalEnviados) * 100) : null,
    };
  }

  async function actualizarEstadoRegla(entrada: {
    actor: ActorCorreo;
    plantilla: PlantillaCorreoCodigo;
    activa: boolean;
    ipAddress?: string | null;
  }): Promise<{ plantilla: PlantillaCorreoCodigo; activa: boolean }> {
    const actor = exigirRolBackoffice(entrada.actor);
    const plantilla = validarPlantillaCorreo(entrada.plantilla);
    if (esPlantillaObligatoria(plantilla)) {
      throw new ErrorCorreo(
        "Los correos obligatorios no pueden desactivarse.",
        "REGLA_OBLIGATORIA",
        400,
      );
    }

    await deps.repositorio.registrarAuditoria({
      actorId: actor.id,
      actorEmail: actor.email ?? null,
      action: "CORREO_REGLA_ACTUALIZADA",
      entityType: "regla_correo",
      entityId: plantilla,
      metadata: {
        plantilla,
        activa: entrada.activa,
      },
      ipAddress: entrada.ipAddress ?? null,
    });

    return { plantilla, activa: entrada.activa };
  }

  async function marcarEnvioAbiertoSimulado(entrada: {
    actor: ActorCorreo;
    envioId: string;
    ipAddress?: string | null;
  }): Promise<EnvioCorreoDTO> {
    const actor = exigirRolBackoffice(entrada.actor);
    const actual = await deps.repositorio.buscarEnvioPorId(entrada.envioId);
    if (!actual) {
      throw new ErrorCorreo("No se encontró el envío indicado.", "ENVIO_NO_ENCONTRADO", 404);
    }
    if (actual.proveedor !== "SIMULADO" || actual.estado !== "ENVIADO") {
      throw new ErrorCorreo(
        "Solo los envíos simulados en estado Enviado pueden marcarse como abiertos manualmente.",
        "APERTURA_NO_PERMITIDA",
        400,
      );
    }

    const actualizado = await deps.repositorio.marcarEnvioAbierto(actual.id, ahora());
    if (!actualizado) {
      throw new ErrorCorreo("No se encontró el envío indicado.", "ENVIO_NO_ENCONTRADO", 404);
    }

    if (!actual.abiertoEn) {
      await deps.repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "CORREO_APERTURA_SIMULADA",
        entityType: "envio_correo",
        entityId: actualizado.id,
        metadata: {
          plantilla: actualizado.plantilla,
          abiertoEn: actualizado.abiertoEn?.toISOString() ?? null,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    }

    return mapearEnvioDto(actualizado);
  }

  async function obtenerDetalleEnvio(
    actor: ActorCorreo,
    envioId: string,
  ): Promise<{ envio: EnvioCorreoDTO; html: string | null; texto: string | null }> {
    exigirRolBackoffice(actor);
    const actual = await deps.repositorio.buscarEnvioPorId(envioId);
    if (!actual) {
      throw new ErrorCorreo("No se encontró el envío indicado.", "ENVIO_NO_ENCONTRADO", 404);
    }
    return {
      envio: mapearEnvioDto(actual),
      html: actual.html,
      texto: actual.texto,
    };
  }

  async function obtenerPreferenciasParticipePorUsuario(usuarioId: string): Promise<{
    participeId: string;
    participeNombre: string;
    participeCorreo: string;
    preferencias: PreferenciasCorreoDTO;
  } | null> {
    // Regla obligatoria: vínculo exclusivo por Participe.usuarioId, nunca por correo.
    const participe = await deps.repositorio.buscarParticipePorUsuarioId(usuarioId);
    if (!participe) {
      return null;
    }
    const guardadas = await deps.repositorio.obtenerPreferenciasPorParticipeId(participe.id);
    return {
      participeId: participe.id,
      participeNombre: participe.nombre,
      participeCorreo: participe.correo,
      preferencias: guardadas ?? { ...PREFERENCIAS_CORREO_POR_DEFECTO },
    };
  }

  async function guardarPreferenciasParticipe(entrada: {
    actor: ActorCorreo;
    preferencias: unknown;
    ipAddress?: string | null;
  }): Promise<PreferenciasCorreoDTO> {
    if (entrada.actor.rol !== "INVERSIONISTA") {
      throw new ErrorCorreo(
        "Solo un inversionista puede modificar sus preferencias de correo.",
        "SIN_PERMISO",
        403,
      );
    }
    const validadas = validarPreferenciasInput(entrada.preferencias);
    const participe = await deps.repositorio.buscarParticipePorUsuarioId(entrada.actor.id);
    if (!participe) {
      throw new ErrorCorreo(
        "Tu usuario aún no está vinculado a una ficha de partícipe.",
        "PARTICIPE_NO_VINCULADO",
        404,
      );
    }

    const guardadas = await deps.repositorio.guardarPreferenciasPorParticipeId(
      participe.id,
      validadas,
    );

    await deps.repositorio.registrarAuditoria({
      actorId: entrada.actor.id,
      actorEmail: entrada.actor.email ?? null,
      action: "CORREO_PREFERENCIAS_ACTUALIZADAS",
      entityType: "preferencia_correo",
      entityId: participe.id,
      metadata: {
        participeId: participe.id,
        preferencias: guardadas,
      },
      ipAddress: entrada.ipAddress ?? null,
    });

    return guardadas;
  }

  return {
    enviarCorreoPlantilla,
    enviarCorreoPrueba,
    obtenerVistaPreviaPlantilla,
    obtenerPanelCorreos,
    actualizarEstadoRegla,
    marcarEnvioAbiertoSimulado,
    obtenerDetalleEnvio,
    obtenerPreferenciasParticipePorUsuario,
    guardarPreferenciasParticipe,
  };
}

export type ServicioCorreo = ReturnType<typeof crearServicioCorreo>;
