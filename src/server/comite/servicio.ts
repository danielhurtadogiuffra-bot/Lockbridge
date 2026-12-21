import { randomBytes, randomUUID } from "node:crypto";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  ETIQUETA_DECISION_VOTO,
  ETIQUETA_RESULTADO_ACTA,
  ErrorComite,
  calcularMayoriaMinima,
  calcularResultadoVotacion,
  puedeGestionarComiteFondo,
  puedeVerComiteFondo,
  puedeVotarComiteFondo,
  validarCondicionVoto,
  validarDecisionVoto,
  validarFechaSesion,
  validarIdsUnicos,
  validarQuorumConfirmado,
  validarTextoComite,
  validarTextoComiteOpcional,
} from "../../lib/comite";
import { ErrorDocumento } from "../documentos";
import {
  calcularSha256,
  validarArchivoPresentacionComite,
  validarSegmentoClave,
} from "../documentos/validacion";
import type {
  ActaComiteDTO,
  ActaRegistroComite,
  DependenciasComite,
  DetalleVotoActa,
  EntradaCrearSesion,
  EntradaEmitirVoto,
  EntradaSubirPresentacion,
  MiembroComiteDTO,
  OperacionElegibleSesionDTO,
  PanelSesionesComiteDTO,
  PresentacionComiteDTO,
  PresentacionRegistroComite,
  SesionComiteDTO,
  SesionRegistroComite,
  VistaComiteOperacionDTO,
  VotoComiteDTO,
  VotoRegistroComite,
} from "./types";

function exigirAutenticado(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorComite("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  return usuario;
}

function exigirPortalEquipo(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  const actor = exigirAutenticado(usuario);
  if (!puede(actor, "portal:equipo")) {
    throw new ErrorComite(
      "No tienes permiso para acceder al comité de inversiones.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function obtenerFondosVisibles(actor: UsuarioAcceso): string[] | undefined {
  if (actor.rol === "ADMIN") {
    return undefined;
  }
  const ids = new Set<string>();
  for (const asignacion of actor.asignaciones) {
    if (puede(actor, "fondo:ver", asignacion.fondoId)) {
      ids.add(asignacion.fondoId);
    }
  }
  return Array.from(ids);
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatearFechaDocumento(fecha: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Lima",
  }).format(fecha);
}

function generarCodigoActa(fecha: Date): string {
  const y = fecha.getUTCFullYear();
  const m = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  const d = String(fecha.getUTCDate()).padStart(2, "0");
  const sufijo = randomBytes(3).toString("hex").toUpperCase();
  return `ACTA-${y}${m}${d}-${sufijo}`;
}

function construirClavePresentacion(
  fondoId: string,
  operacionId: string,
  extension: string,
): string {
  const fondoSeguro = validarSegmentoClave(fondoId, "fondo");
  const opSeguro = validarSegmentoClave(operacionId, "operacion");
  const extSegura = extension.replace(/[^a-z0-9.]/g, "");
  return `documentos/${fondoSeguro}/comite-${opSeguro}/${randomUUID()}${extSegura}`;
}

function mapearPresentacionDTO(reg: PresentacionRegistroComite): PresentacionComiteDTO {
  return {
    id: reg.id,
    operacionId: reg.operacionId,
    documentoId: reg.documentoId,
    version: reg.version,
    esActual: reg.esActual,
    notas: reg.notas,
    subidoPorCorreo: reg.subidoPorCorreo,
    createdAt: reg.createdAt.toISOString(),
    documento: {
      id: reg.documento.id,
      fondoId: reg.documento.fondoId,
      nombre: reg.documento.nombre,
      nombreArchivo: reg.documento.nombreArchivo,
      mimeType: reg.documento.mimeType,
      tamanoBytes: reg.documento.tamanoBytes,
      version: reg.documento.version,
      hashSha256: reg.documento.hashSha256,
      createdAt: reg.documento.createdAt.toISOString(),
    },
  };
}

function mapearVotoDTO(reg: VotoRegistroComite): VotoComiteDTO {
  return {
    id: reg.id,
    sesionId: reg.sesionId,
    operacionId: reg.operacionId,
    presentacionId: reg.presentacionId,
    presentacionVersion: reg.presentacionVersion,
    usuarioId: reg.usuarioId,
    usuarioNombre: reg.usuarioNombre,
    usuarioCorreo: reg.usuarioCorreo,
    decision: reg.decision,
    condicion: reg.condicion,
    createdAt: reg.createdAt.toISOString(),
    updatedAt: reg.updatedAt.toISOString(),
  };
}

function leerDetalleVotos(raw: unknown): DetalleVotoActa[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const resultado: DetalleVotoActa[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.usuarioId === "string" &&
      typeof obj.usuarioNombre === "string" &&
      typeof obj.usuarioCorreo === "string" &&
      (obj.decision === "APROBAR" ||
        obj.decision === "APROBAR_CON_CONDICIONES" ||
        obj.decision === "RECHAZAR")
    ) {
      resultado.push({
        usuarioId: obj.usuarioId,
        usuarioNombre: obj.usuarioNombre,
        usuarioCorreo: obj.usuarioCorreo,
        decision: obj.decision,
        condicion: typeof obj.condicion === "string" ? obj.condicion : null,
        emitidoEn: typeof obj.emitidoEn === "string" ? obj.emitidoEn : "",
      });
    }
  }
  return resultado;
}

function mapearActaDTO(reg: ActaRegistroComite): ActaComiteDTO {
  return {
    id: reg.id,
    codigoActa: reg.codigoActa,
    sesionId: reg.sesionId,
    sesionTitulo: reg.sesionTitulo,
    sesionFecha: reg.sesionFecha.toISOString(),
    operacionId: reg.operacionId,
    operacionNombre: reg.operacionNombre,
    fondoNombre: reg.fondoNombre,
    presentacionId: reg.presentacionId,
    presentacionVersion: reg.presentacionVersion,
    documentoId: reg.documentoId,
    documentoNombreArchivo: reg.documentoNombreArchivo,
    documentoMimeType: reg.documentoMimeType,
    documentoHashSha256: reg.documentoHashSha256,
    resultado: reg.resultado,
    condiciones: reg.condiciones,
    votosAprobar: reg.votosAprobar,
    votosCondiciones: reg.votosCondiciones,
    votosRechazar: reg.votosRechazar,
    totalMiembros: reg.totalMiembros,
    esVigente: reg.esVigente,
    detalleVotos: leerDetalleVotos(reg.detalleVotosJson),
    emitidaEn: reg.emitidaEn.toISOString(),
    emitidaPorCorreo: reg.emitidaPorCorreo,
  };
}

function mapearSesionDTO(
  sesion: SesionRegistroComite,
  actor: UsuarioAcceso,
  miembrosFondo: MiembroComiteDTO[],
  presentacionesPorOp: Map<string, PresentacionRegistroComite>,
  actasPorOp: Map<string, ActaRegistroComite>,
  votosPorSesionOp: Map<string, number>,
): SesionComiteDTO {
  return {
    id: sesion.id,
    fondoId: sesion.fondoId,
    fondoNombre: sesion.fondo.nombre,
    fondoCodigo: sesion.fondo.codigo,
    titulo: sesion.titulo,
    fechaProgramada: sesion.fechaProgramada.toISOString(),
    lugarOEnlace: sesion.lugarOEnlace,
    estado: sesion.estado,
    quorumRequerido: sesion.quorumRequerido,
    miembrosPresentesIds: sesion.miembrosPresentesIds,
    quorumConfirmado: sesion.quorumConfirmado,
    quorumConfirmadoEn: sesion.quorumConfirmadoEn ? sesion.quorumConfirmadoEn.toISOString() : null,
    creadoPorCorreo: sesion.creadoPorCorreo,
    totalMiembrosFondo: miembrosFondo.length,
    puedeGestionar: puedeGestionarComiteFondo(actor, sesion.fondoId),
    miembrosFondo,
    operaciones: sesion.operaciones.map((item) => {
      const pres = presentacionesPorOp.get(item.operacionId);
      const acta = actasPorOp.get(item.operacionId);
      return {
        operacionId: item.operacionId,
        orden: item.orden,
        nombre: item.operacion.nombre,
        monto: item.operacion.monto.toFixed(2),
        moneda: item.operacion.moneda,
        etapa: item.operacion.etapa,
        comiteCerradaEn: item.operacion.comiteCerradaEn
          ? item.operacion.comiteCerradaEn.toISOString()
          : null,
        presentacionActualVersion: pres ? pres.version : null,
        actaVigenteResultado: acta ? acta.resultado : null,
        actaVigenteCondiciones: acta ? acta.condiciones : null,
        votosEmitidos: votosPorSesionOp.get(`${sesion.id}:${item.operacionId}`) ?? 0,
      };
    }),
  };
}

function convertirErrorDocumento(error: unknown): never {
  if (error instanceof ErrorDocumento) {
    throw new ErrorComite(error.message, error.codigo, error.statusHttp);
  }
  throw error;
}

function renderizarActaHtml(acta: ActaComiteDTO): string {
  const etiquetaResultado = ETIQUETA_RESULTADO_ACTA[acta.resultado];
  const filasVotos = acta.detalleVotos
    .map(
      (v) => `
      <tr>
        <td>${escaparHtml(v.usuarioNombre)} (${escaparHtml(v.usuarioCorreo)})</td>
        <td>${escaparHtml(ETIQUETA_DECISION_VOTO[v.decision])}</td>
        <td>${v.condicion ? escaparHtml(v.condicion) : "—"}</td>
      </tr>`,
    )
    .join("");

  const seccionCondiciones = acta.condiciones
    ? `<section class="bloque">
        <h2>Condiciones registradas</h2>
        <p style="white-space: pre-line">${escaparHtml(acta.condiciones)}</p>
      </section>`
    : "";

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Acta ${escaparHtml(acta.codigoActa)} · ${escaparHtml(acta.operacionNombre)}</title>
  <style>
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; margin: 32px; color: CanvasText; background: Canvas; line-height: 1.5; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    h2 { font-size: 15px; margin: 0 0 8px; }
    .meta { font-size: 13px; margin: 0 0 20px; opacity: 0.8; }
    .bloque { border: 1px solid currentColor; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; }
    .resumen { display: flex; flex-wrap: wrap; gap: 18px; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid currentColor; padding: 8px 10px; text-align: left; }
    footer { margin-top: 24px; font-size: 12px; opacity: 0.75; }
  </style>
</head>
<body>
  <header>
    <h1>Acta de comité de inversiones · ${escaparHtml(acta.codigoActa)}</h1>
    <p class="meta">Lockbridge Capital SAC · Emitida el ${escaparHtml(formatearFechaDocumento(new Date(acta.emitidaEn)))} · ${acta.esVigente ? "Vigente" : "Reemplazada por nueva versión"}</p>
  </header>

  <section class="bloque">
    <h2>Identificación</h2>
    <p><strong>Fondo:</strong> ${escaparHtml(acta.fondoNombre)}</p>
    <p><strong>Operación:</strong> ${escaparHtml(acta.operacionNombre)}</p>
    <p><strong>Sesión:</strong> ${escaparHtml(acta.sesionTitulo)} (${escaparHtml(formatearFechaDocumento(new Date(acta.sesionFecha)))})</p>
    <p><strong>Resultado:</strong> ${escaparHtml(etiquetaResultado)}</p>
  </section>

  <section class="bloque">
    <h2>Presentación votada adjunta</h2>
    <p><strong>Versión:</strong> v${acta.presentacionVersion}</p>
    <p><strong>Archivo:</strong> ${escaparHtml(acta.documentoNombreArchivo)}</p>
    <p><strong>Integridad SHA-256:</strong> ${escaparHtml(acta.documentoHashSha256)}</p>
  </section>

  <section class="bloque">
    <h2>Resultado de la votación</h2>
    <div class="resumen">
      <span><strong>Aprueba:</strong> ${acta.votosAprobar}</span>
      <span><strong>Con condiciones:</strong> ${acta.votosCondiciones}</span>
      <span><strong>Rechaza:</strong> ${acta.votosRechazar}</span>
      <span><strong>Total de miembros del comité:</strong> ${acta.totalMiembros}</span>
    </div>
  </section>

  ${seccionCondiciones}

  <section class="bloque">
    <h2>Detalle de votos</h2>
    <table>
      <thead>
        <tr>
          <th>Miembro del comité</th>
          <th>Decisión</th>
          <th>Condición</th>
        </tr>
      </thead>
      <tbody>
        ${filasVotos}
      </tbody>
    </table>
  </section>

  <footer>
    Documento generado automáticamente por la plataforma Lockbridge. El comité evalúa y aprueba la presentación indicada; las condiciones son requisitos previos a la formalización y desembolso.
  </footer>
</body>
</html>`;
}

export function crearServicioComite(deps: DependenciasComite) {
  const { repositorio, almacenamiento } = deps;
  const reloj = deps.ahora ?? (() => new Date());

  async function construirVistaOperacion(
    actor: UsuarioAcceso,
    operacionId: string,
  ): Promise<VistaComiteOperacionDTO> {
    const op = await repositorio.obtenerOperacionPorId(operacionId);
    if (!op) {
      throw new ErrorComite(
        "No se encontró la operación solicitada.",
        "OPERACION_NO_ENCONTRADA",
        404,
      );
    }

    if (op.fondoId === null) {
      if (actor.rol === "COMITE") {
        throw new ErrorComite(
          "No tienes permiso para acceder a esta operación.",
          "SIN_PERMISO",
          403,
        );
      }
      return {
        operacion: {
          id: op.id,
          fondoId: null,
          fondoNombre: "Sin fondo asignado",
          fondoCodigo: "SIN-FONDO",
          nombre: op.nombre,
          tipo: op.tipo,
          monto: op.monto.toFixed(2),
          moneda: op.moneda,
          etapa: op.etapa,
          comiteCerradaEn: op.comiteCerradaEn ? op.comiteCerradaEn.toISOString() : null,
          originadorNombre: op.originadorNombre,
        },
        permisos: {
          puedeGestionar: false,
          puedeVotar: false,
          puedePasarAFormalizacion: false,
        },
        estaCerradaRechazada: op.comiteCerradaEn !== null,
        presentacionActual: null,
        presentaciones: [],
        miembrosComite: [],
        sesionActiva: null,
        sesionesDisponiblesFondo: [],
        conteoVotacion: calcularResultadoVotacion(0, []),
        votos: [],
        miVoto: null,
        actaVigente: null,
        actas: [],
        anexosEvaluacion: [],
      };
    }

    if (!puedeVerComiteFondo(actor, op.fondoId)) {
      throw new ErrorComite(
        "No tienes permiso para consultar el comité de esta operación.",
        "SIN_PERMISO",
        403,
      );
    }

    const [presentaciones, miembrosComite, sesionesFondo, actas, anexosEvaluacion] =
      await Promise.all([
        repositorio.listarPresentacionesOperacion(op.id),
        repositorio.listarMiembrosComiteFondo(op.fondoId),
        repositorio.listarSesionesPorFondos([op.fondoId]),
        repositorio.listarActasOperacion(op.id),
        repositorio.listarAnexosEvaluacion(op.id),
      ]);

    const presentacionActual = presentaciones.find((p) => p.esActual) ?? presentaciones[0] ?? null;
    const actaVigente =
      (presentacionActual
        ? actas.find((a) => a.esVigente && a.presentacionId === presentacionActual.id)
        : null) ?? null;

    const sesionesConOperacion = sesionesFondo.filter((s) =>
      s.operaciones.some((item) => item.operacionId === op.id),
    );
    const sesionActivaRegistro =
      sesionesConOperacion.find((s) => s.estado !== "CERRADA" && s.quorumConfirmado) ??
      sesionesConOperacion.find((s) => s.estado !== "CERRADA") ??
      sesionesConOperacion[0] ??
      null;

    const votosRegistro =
      sesionActivaRegistro && presentacionActual
        ? (await repositorio.listarVotosOperacion(op.id, sesionActivaRegistro.id)).filter(
            (v) => v.presentacionId === presentacionActual.id,
          )
        : [];

    const conteoVotacion = calcularResultadoVotacion(
      miembrosComite.length,
      votosRegistro.map((v) => ({
        usuarioId: v.usuarioId,
        usuarioNombre: v.usuarioNombre,
        decision: v.decision,
        condicion: v.condicion,
      })),
    );

    const presentacionesActualMap = new Map<string, PresentacionRegistroComite>();
    if (presentacionActual) {
      presentacionesActualMap.set(op.id, presentacionActual);
    }
    const actasVigenteMap = new Map<string, ActaRegistroComite>();
    if (actaVigente) {
      actasVigenteMap.set(op.id, actaVigente);
    }
    const votosCountMap = new Map<string, number>();
    if (sesionActivaRegistro) {
      votosCountMap.set(`${sesionActivaRegistro.id}:${op.id}`, votosRegistro.length);
    }

    const puedeGestionar = puedeGestionarComiteFondo(actor, op.fondoId);
    const puedeVotar = puedeVotarComiteFondo(actor, op.fondoId);
    const estaCerradaRechazada = op.comiteCerradaEn !== null;
    const puedePasarAFormalizacion =
      puedeGestionar &&
      !estaCerradaRechazada &&
      op.etapa !== "FORMALIZACION" &&
      op.etapa !== "DESEMBOLSADO" &&
      actaVigente !== null &&
      (actaVigente.resultado === "APROBADO" ||
        actaVigente.resultado === "APROBADO_CON_CONDICIONES");

    const miVotoRegistro = votosRegistro.find((v) => v.usuarioId === actor.id) ?? null;

    return {
      operacion: {
        id: op.id,
        fondoId: op.fondoId,
        fondoNombre: op.fondo?.nombre ?? "",
        fondoCodigo: op.fondo?.codigo ?? "",
        nombre: op.nombre,
        tipo: op.tipo,
        monto: op.monto.toFixed(2),
        moneda: op.moneda,
        etapa: op.etapa,
        comiteCerradaEn: op.comiteCerradaEn ? op.comiteCerradaEn.toISOString() : null,
        originadorNombre: op.originadorNombre,
      },
      permisos: {
        puedeGestionar,
        puedeVotar,
        puedePasarAFormalizacion,
      },
      estaCerradaRechazada,
      presentacionActual: presentacionActual ? mapearPresentacionDTO(presentacionActual) : null,
      presentaciones: presentaciones.map(mapearPresentacionDTO),
      miembrosComite,
      sesionActiva: sesionActivaRegistro
        ? mapearSesionDTO(
            sesionActivaRegistro,
            actor,
            miembrosComite,
            presentacionesActualMap,
            actasVigenteMap,
            votosCountMap,
          )
        : null,
      sesionesDisponiblesFondo: sesionesFondo
        .filter(
          (s) =>
            s.estado !== "CERRADA" && !s.operaciones.some((item) => item.operacionId === op.id),
        )
        .map((s) => ({
          id: s.id,
          titulo: s.titulo,
          fechaProgramada: s.fechaProgramada.toISOString(),
          estado: s.estado,
        })),
      conteoVotacion,
      votos: votosRegistro.map(mapearVotoDTO),
      miVoto: miVotoRegistro ? mapearVotoDTO(miVotoRegistro) : null,
      actaVigente: actaVigente ? mapearActaDTO(actaVigente) : null,
      actas: actas.map(mapearActaDTO),
      anexosEvaluacion,
    };
  }

  return {
    async obtenerVistaComiteOperacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
    ): Promise<VistaComiteOperacionDTO> {
      const actor = exigirPortalEquipo(usuario);
      return construirVistaOperacion(actor, operacionId);
    },

    async subirPresentacionComite(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaSubirPresentacion,
    ): Promise<VistaComiteOperacionDTO> {
      const actor = exigirPortalEquipo(usuario);
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorComite(
          "No se encontró la operación solicitada.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }
      if (!op.fondoId) {
        throw new ErrorComite(
          "Asigna un fondo destino a la operación antes de subir la presentación a comité.",
          "FONDO_REQUERIDO",
          400,
        );
      }
      if (!puedeGestionarComiteFondo(actor, op.fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para subir presentaciones a comité en este fondo.",
          "SIN_PERMISO",
          403,
        );
      }
      if (op.comiteCerradaEn !== null) {
        throw new ErrorComite(
          "Esta operación fue rechazada por el comité y quedó cerrada.",
          "OPERACION_CERRADA",
          409,
        );
      }
      if (op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO") {
        throw new ErrorComite(
          "La operación ya avanzó a formalización o desembolso; no se puede reemplazar la presentación aprobada.",
          "OPERACION_YA_APROBADA",
          409,
        );
      }

      const notas = validarTextoComiteOpcional(input.notas, 500);
      let archivo;
      try {
        archivo = validarArchivoPresentacionComite({
          nombreArchivo: input.nombreArchivo,
          mimeType: input.mimeType,
          contenido: input.contenido,
        });
      } catch (error) {
        convertirErrorDocumento(error);
      }

      const [presentacionesPrevias, votosPrevios] = await Promise.all([
        repositorio.listarPresentacionesOperacion(op.id),
        repositorio.listarVotosOperacion(op.id),
      ]);
      const versionAnterior = presentacionesPrevias.reduce(
        (max, item) => Math.max(max, item.version),
        0,
      );
      const versionNueva = versionAnterior + 1;
      const hashSha256 = calcularSha256(archivo.buffer);
      const ruta = construirClavePresentacion(op.fondoId, op.id, archivo.extension);
      const codigoDocumento = `comite-${op.id}`.slice(0, 80);

      await almacenamiento.guardar(ruta, archivo.buffer, archivo.mimeType);

      const votosReiniciados = votosPrevios.length;

      await repositorio.crearPresentacionYReiniciarVotos({
        operacionId: op.id,
        fondoId: op.fondoId,
        codigoDocumento,
        documento: {
          nombre: `Presentación a comité · ${op.nombre}`,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          tamanoBytes: archivo.tamanoBytes,
          ruta,
          hashSha256,
          subidoPorId: actor.id,
          subidoPorCorreo: actor.email ?? "",
        },
        notas,
        subidoPorId: actor.id,
        subidoPorCorreo: actor.email ?? "",
        proximaAccion: `Presentación v${versionNueva} cargada · lista para votación`,
        auditoriaSubida: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "COMITE_PRESENTACION_SUBIDA",
          entityType: "operacion",
          metadata: {
            operacionId: op.id,
            fondoId: op.fondoId,
            versionAnterior,
            versionNueva,
            nombreArchivo: archivo.nombreArchivo,
            mimeType: archivo.mimeType,
            tamanoBytes: archivo.tamanoBytes,
            hashSha256,
            votosReiniciados,
          },
          ipAddress: input.ipAddress ?? null,
        },
        auditoriaReinicio:
          votosReiniciados > 0
            ? {
                actorId: actor.id,
                actorEmail: actor.email ?? null,
                action: "COMITE_VOTOS_REINICIADOS",
                entityType: "operacion",
                metadata: {
                  operacionId: op.id,
                  fondoId: op.fondoId,
                  versionAnterior,
                  versionNueva,
                  votosEliminados: votosReiniciados,
                  votantesPrevios: votosPrevios.map((v) => v.usuarioCorreo),
                },
                ipAddress: input.ipAddress ?? null,
              }
            : null,
      });

      return construirVistaOperacion(actor, op.id);
    },

    async listarPanelSesionesComite(
      usuario: UsuarioAcceso | null | undefined,
      fondoIdFiltro?: string | null,
    ): Promise<PanelSesionesComiteDTO> {
      const actor = exigirPortalEquipo(usuario);
      const fondosIds = obtenerFondosVisibles(actor);
      const fondos = await repositorio.listarFondos(fondosIds);

      const filtroLimpio = fondoIdFiltro?.trim() || null;
      if (filtroLimpio && !puedeVerComiteFondo(actor, filtroLimpio)) {
        throw new ErrorComite(
          "No tienes permiso para consultar las sesiones de este fondo.",
          "SIN_PERMISO",
          403,
        );
      }

      const idsConsulta = filtroLimpio ? [filtroLimpio] : fondos.map((f) => f.id);
      if (idsConsulta.length === 0) {
        return {
          usuario: {
            id: actor.id,
            nombre: actor.nombre ?? actor.email ?? "Equipo Lockbridge",
            rol: actor.rol,
          },
          fondos,
          fondoFiltroId: filtroLimpio,
          puedeCrearSesion: false,
          proximas: [],
          anteriores: [],
          operacionesElegibles: [],
          miembrosPorFondo: {},
        };
      }

      const [sesiones, operacionesFondos, miembrosEntries] = await Promise.all([
        repositorio.listarSesionesPorFondos(idsConsulta),
        repositorio.listarOperacionesPorFondos(idsConsulta),
        Promise.all(
          idsConsulta.map(
            async (fId) => [fId, await repositorio.listarMiembrosComiteFondo(fId)] as const,
          ),
        ),
      ]);

      const miembrosPorFondo: Record<string, MiembroComiteDTO[]> = {};
      for (const [fId, lista] of miembrosEntries) {
        miembrosPorFondo[fId] = lista;
      }

      const allOpIds = Array.from(
        new Set([
          ...operacionesFondos.map((o) => o.id),
          ...sesiones.flatMap((s) => s.operaciones.map((item) => item.operacionId)),
        ]),
      );

      const [presentacionesActuales, actasVigentes] =
        allOpIds.length > 0
          ? await Promise.all([
              repositorio.listarPresentacionesActualesPorOperaciones(allOpIds),
              repositorio.listarActasVigentesPorOperaciones(allOpIds),
            ])
          : [[], []];

      const presPorOp = new Map<string, PresentacionRegistroComite>();
      for (const pres of presentacionesActuales) {
        presPorOp.set(pres.operacionId, pres);
      }
      const actaPorOp = new Map<string, ActaRegistroComite>();
      for (const acta of actasVigentes) {
        actaPorOp.set(acta.operacionId, acta);
      }

      const votosCountMap = new Map<string, number>();
      await Promise.all(
        sesiones.flatMap((sesion) =>
          sesion.operaciones.map(async (item) => {
            const pres = presPorOp.get(item.operacionId);
            if (!pres) {
              votosCountMap.set(`${sesion.id}:${item.operacionId}`, 0);
              return;
            }
            const votos = await repositorio.listarVotosOperacion(item.operacionId, sesion.id);
            const vigentes = votos.filter((v) => v.presentacionId === pres.id).length;
            votosCountMap.set(`${sesion.id}:${item.operacionId}`, vigentes);
          }),
        ),
      );

      const sesionesDTO = sesiones.map((s) =>
        mapearSesionDTO(
          s,
          actor,
          miembrosPorFondo[s.fondoId] ?? [],
          presPorOp,
          actaPorOp,
          votosCountMap,
        ),
      );

      const proximas = sesionesDTO
        .filter((s) => s.estado !== "CERRADA")
        .sort((a, b) => a.fechaProgramada.localeCompare(b.fechaProgramada));
      const anteriores = sesionesDTO
        .filter((s) => s.estado === "CERRADA")
        .sort((a, b) => b.fechaProgramada.localeCompare(a.fechaProgramada));

      const operacionesElegibles: OperacionElegibleSesionDTO[] = operacionesFondos
        .filter(
          (o) =>
            o.fondoId !== null &&
            o.comiteCerradaEn === null &&
            o.etapa !== "FORMALIZACION" &&
            o.etapa !== "DESEMBOLSADO",
        )
        .map((o) => {
          const pres = presPorOp.get(o.id);
          return {
            id: o.id,
            fondoId: o.fondoId!,
            fondoNombre: o.fondo?.nombre ?? "",
            nombre: o.nombre,
            monto: o.monto.toFixed(2),
            moneda: o.moneda,
            etapa: o.etapa,
            presentacionVersion: pres ? pres.version : null,
            tienePresentacion: Boolean(pres),
          };
        });

      const puedeCrearSesion = fondos.some((f) => puedeGestionarComiteFondo(actor, f.id));

      return {
        usuario: {
          id: actor.id,
          nombre: actor.nombre ?? actor.email ?? "Equipo Lockbridge",
          rol: actor.rol,
        },
        fondos,
        fondoFiltroId: filtroLimpio,
        puedeCrearSesion,
        proximas,
        anteriores,
        operacionesElegibles,
        miembrosPorFondo,
      };
    },

    async crearSesionComite(
      usuario: UsuarioAcceso | null | undefined,
      input: EntradaCrearSesion,
    ): Promise<SesionComiteDTO> {
      const actor = exigirPortalEquipo(usuario);
      const fondoId = validarTextoComite(input.fondoId, "El fondo", 2, 120);
      if (!puedeGestionarComiteFondo(actor, fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para programar sesiones de comité en este fondo.",
          "SIN_PERMISO",
          403,
        );
      }

      const fondo = await repositorio.obtenerFondoPorId(fondoId);
      if (!fondo) {
        throw new ErrorComite("El fondo seleccionado no existe.", "FONDO_NO_ENCONTRADO", 404);
      }

      const titulo = validarTextoComite(input.titulo, "El título de la sesión", 3, 160);
      const fechaProgramada = validarFechaSesion(input.fechaProgramada);
      const lugarOEnlace = validarTextoComiteOpcional(input.lugarOEnlace, 240);
      const operacionesIds = validarIdsUnicos(input.operacionesIds, "las operaciones en agenda");

      if (operacionesIds.length === 0) {
        throw new ErrorComite(
          "Selecciona al menos una operación con presentación vigente para la agenda.",
          "AGENDA_VACIA",
          400,
        );
      }

      const miembrosFondo = await repositorio.listarMiembrosComiteFondo(fondoId);
      if (miembrosFondo.length === 0) {
        throw new ErrorComite(
          "Asigna al menos un miembro con rol Comité a este fondo antes de programar la sesión.",
          "SIN_MIEMBROS_COMITE",
          409,
        );
      }

      const presentaciones =
        await repositorio.listarPresentacionesActualesPorOperaciones(operacionesIds);
      const presPorOp = new Map(presentaciones.map((p) => [p.operacionId, p]));

      for (const opId of operacionesIds) {
        const op = await repositorio.obtenerOperacionPorId(opId);
        if (!op || op.fondoId !== fondoId) {
          throw new ErrorComite(
            "Una de las operaciones seleccionadas no pertenece al fondo indicado.",
            "OPERACION_INVALIDA",
            400,
          );
        }
        if (op.comiteCerradaEn !== null) {
          throw new ErrorComite(
            `La operación "${op.nombre}" fue rechazada por el comité y quedó cerrada.`,
            "OPERACION_CERRADA",
            409,
          );
        }
        if (op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO") {
          throw new ErrorComite(
            `La operación "${op.nombre}" ya pasó a formalización o desembolso.`,
            "OPERACION_YA_APROBADA",
            409,
          );
        }
        if (!presPorOp.has(opId)) {
          throw new ErrorComite(
            `Sin presentación a comité vigente no se puede convocar la votación de "${op.nombre}".`,
            "SIN_PRESENTACION",
            400,
          );
        }
      }

      const quorumRequerido = calcularMayoriaMinima(miembrosFondo.length);
      const creada = await repositorio.crearSesionConAuditoria({
        fondoId,
        titulo,
        fechaProgramada,
        lugarOEnlace,
        quorumRequerido,
        operacionesIds,
        creadoPorId: actor.id,
        creadoPorCorreo: actor.email ?? "",
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "COMITE_SESION_CREADA",
          entityType: "sesion_comite",
          metadata: {
            fondoId,
            titulo,
            fechaProgramada: fechaProgramada.toISOString(),
            quorumRequerido,
            operacionesIds,
          },
          ipAddress: input.ipAddress ?? null,
        },
      });

      return mapearSesionDTO(creada, actor, miembrosFondo, presPorOp, new Map(), new Map());
    },

    async agregarOperacionASesion(
      usuario: UsuarioAcceso | null | undefined,
      sesionId: string,
      operacionId: string,
      ipAddress?: string | null,
    ): Promise<SesionComiteDTO> {
      const actor = exigirPortalEquipo(usuario);
      const sesion = await repositorio.obtenerSesionPorId(sesionId);
      if (!sesion) {
        throw new ErrorComite("No se encontró la sesión de comité.", "SESION_NO_ENCONTRADA", 404);
      }
      if (!puedeGestionarComiteFondo(actor, sesion.fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para actualizar la agenda de esta sesión.",
          "SIN_PERMISO",
          403,
        );
      }
      if (sesion.estado === "CERRADA") {
        throw new ErrorComite(
          "La sesión ya se encuentra cerrada y no admite cambios en su agenda.",
          "SESION_CERRADA",
          409,
        );
      }

      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op || op.fondoId !== sesion.fondoId) {
        throw new ErrorComite(
          "La operación no pertenece al fondo de esta sesión.",
          "OPERACION_INVALIDA",
          400,
        );
      }
      if (op.comiteCerradaEn !== null) {
        throw new ErrorComite(
          "Esta operación fue rechazada por el comité y quedó cerrada.",
          "OPERACION_CERRADA",
          409,
        );
      }
      if (op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO") {
        throw new ErrorComite(
          "La operación ya pasó a formalización o desembolso.",
          "OPERACION_YA_APROBADA",
          409,
        );
      }

      const presActuales = await repositorio.listarPresentacionesActualesPorOperaciones([op.id]);
      if (presActuales.length === 0) {
        throw new ErrorComite(
          `Sin presentación a comité vigente no se puede convocar la votación de "${op.nombre}".`,
          "SIN_PRESENTACION",
          400,
        );
      }

      const actualizada = await repositorio.agregarOperacionASesionConAuditoria({
        sesionId: sesion.id,
        operacionId: op.id,
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "COMITE_AGENDA_ACTUALIZADA",
          entityType: "sesion_comite",
          entityId: sesion.id,
          metadata: {
            sesionId: sesion.id,
            operacionId: op.id,
            fondoId: sesion.fondoId,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      const miembrosFondo = await repositorio.listarMiembrosComiteFondo(actualizada.fondoId);
      const opIds = actualizada.operaciones.map((item) => item.operacionId);
      const [presList, actasList] = await Promise.all([
        repositorio.listarPresentacionesActualesPorOperaciones(opIds),
        repositorio.listarActasVigentesPorOperaciones(opIds),
      ]);

      return mapearSesionDTO(
        actualizada,
        actor,
        miembrosFondo,
        new Map(presList.map((p) => [p.operacionId, p])),
        new Map(actasList.map((a) => [a.operacionId, a])),
        new Map(),
      );
    },

    async confirmarQuorumSesion(
      usuario: UsuarioAcceso | null | undefined,
      sesionId: string,
      miembrosPresentesRaw: unknown,
      ipAddress?: string | null,
    ): Promise<SesionComiteDTO> {
      const actor = exigirPortalEquipo(usuario);
      const sesion = await repositorio.obtenerSesionPorId(sesionId);
      if (!sesion) {
        throw new ErrorComite("No se encontró la sesión de comité.", "SESION_NO_ENCONTRADA", 404);
      }
      if (!puedeGestionarComiteFondo(actor, sesion.fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para confirmar el quórum de esta sesión.",
          "SIN_PERMISO",
          403,
        );
      }
      if (sesion.estado === "CERRADA") {
        throw new ErrorComite("La sesión ya está cerrada.", "SESION_CERRADA", 409);
      }

      const miembrosPresentesIds = validarIdsUnicos(
        miembrosPresentesRaw,
        "los miembros asistentes",
      );
      const miembrosFondo = await repositorio.listarMiembrosComiteFondo(sesion.fondoId);
      const validacion = validarQuorumConfirmado(
        miembrosFondo.map((m) => m.id),
        miembrosPresentesIds,
        sesion.quorumRequerido,
      );

      if (!validacion.valido) {
        throw new ErrorComite(
          `Se necesitan al menos ${validacion.requerido} de ${miembrosFondo.length} miembros del comité asignados al fondo para confirmar quórum.`,
          "QUORUM_INSUFICIENTE",
          400,
        );
      }

      const ahora = reloj();
      const actualizada = await repositorio.confirmarQuorumConAuditoria({
        sesionId: sesion.id,
        miembrosPresentesIds: validacion.presentesUnicos,
        confirmadoPorId: actor.id,
        confirmadoEn: ahora,
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "COMITE_QUORUM_CONFIRMADO",
          entityType: "sesion_comite",
          entityId: sesion.id,
          metadata: {
            sesionId: sesion.id,
            fondoId: sesion.fondoId,
            quorumRequerido: validacion.requerido,
            presentesCount: validacion.presentesUnicos.length,
            miembrosPresentesIds: validacion.presentesUnicos,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      const opIds = actualizada.operaciones.map((item) => item.operacionId);
      const [presList, actasList] =
        opIds.length > 0
          ? await Promise.all([
              repositorio.listarPresentacionesActualesPorOperaciones(opIds),
              repositorio.listarActasVigentesPorOperaciones(opIds),
            ])
          : [[], []];

      return mapearSesionDTO(
        actualizada,
        actor,
        miembrosFondo,
        new Map(presList.map((p) => [p.operacionId, p])),
        new Map(actasList.map((a) => [a.operacionId, a])),
        new Map(),
      );
    },

    async emitirVotoComite(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaEmitirVoto,
    ): Promise<VistaComiteOperacionDTO> {
      const actor = exigirPortalEquipo(usuario);
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorComite(
          "No se encontró la operación solicitada.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      if (!puedeVotarComiteFondo(actor, op.fondoId)) {
        throw new ErrorComite(
          "Solo los miembros con rol Comité asignados a este fondo pueden votar.",
          "SOLO_COMITE_ASIGNADO",
          403,
        );
      }

      if (op.comiteCerradaEn !== null) {
        throw new ErrorComite(
          "Esta operación fue rechazada por el comité y quedó cerrada.",
          "OPERACION_CERRADA",
          409,
        );
      }
      if (op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO") {
        throw new ErrorComite(
          "La operación ya pasó a formalización o desembolso.",
          "OPERACION_YA_APROBADA",
          409,
        );
      }

      const presentaciones = await repositorio.listarPresentacionesOperacion(op.id);
      const presentacionActual = presentaciones.find((p) => p.esActual) ?? null;
      if (!presentacionActual) {
        throw new ErrorComite(
          "Sin presentación vigente no se puede votar esta operación.",
          "SIN_PRESENTACION",
          400,
        );
      }

      const sesionesFondo = await repositorio.listarSesionesPorFondos([op.fondoId!]);
      const sesionObjetivo = input.sesionId
        ? sesionesFondo.find((s) => s.id === input.sesionId)
        : (sesionesFondo.find(
            (s) =>
              s.estado !== "CERRADA" &&
              s.quorumConfirmado &&
              s.operaciones.some((item) => item.operacionId === op.id),
          ) ??
          sesionesFondo.find(
            (s) =>
              s.estado !== "CERRADA" && s.operaciones.some((item) => item.operacionId === op.id),
          ));

      if (
        !sesionObjetivo ||
        !sesionObjetivo.operaciones.some((item) => item.operacionId === op.id)
      ) {
        throw new ErrorComite(
          "La operación debe estar incluida en la agenda de una sesión de comité activa.",
          "SIN_SESION_ACTIVA",
          409,
        );
      }

      if (!sesionObjetivo.quorumConfirmado) {
        throw new ErrorComite(
          "No se puede votar hasta confirmar el quórum de la sesión.",
          "QUORUM_PENDIENTE",
          409,
        );
      }

      const actas = await repositorio.listarActasOperacion(op.id);
      const yaConActa = actas.some(
        (a) => a.esVigente && a.presentacionId === presentacionActual.id,
      );
      if (yaConActa) {
        throw new ErrorComite(
          "La votación para esta versión de la presentación ya cerró con un acta emitida.",
          "VOTACION_CERRADA",
          409,
        );
      }

      const decision = validarDecisionVoto(input.decision);
      const condicion = validarCondicionVoto(decision, input.condicion);
      const miembrosFondo = await repositorio.listarMiembrosComiteFondo(op.fondoId!);
      const ahora = reloj();

      await repositorio.registrarVotoYActualizarActa({
        sesionId: sesionObjetivo.id,
        operacionId: op.id,
        presentacionId: presentacionActual.id,
        presentacionVersion: presentacionActual.version,
        documentoId: presentacionActual.documentoId,
        usuarioId: actor.id,
        usuarioNombre: actor.nombre ?? actor.email ?? "Miembro del comité",
        usuarioCorreo: actor.email ?? "",
        decision,
        condicion,
        totalMiembros: miembrosFondo.length,
        ahora,
        codigoActa: generarCodigoActa(ahora),
        ipAddress: input.ipAddress ?? null,
        auditoriaVoto: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "COMITE_VOTO_EMITIDO",
          entityType: "operacion",
          metadata: {
            operacionId: op.id,
            fondoId: op.fondoId,
            sesionId: sesionObjetivo.id,
            presentacionId: presentacionActual.id,
            presentacionVersion: presentacionActual.version,
            decision,
            tieneCondicion: Boolean(condicion),
          },
          ipAddress: input.ipAddress ?? null,
        },
        evaluarActa: (votosActuales) => {
          const conteo = calcularResultadoVotacion(
            miembrosFondo.length,
            votosActuales.map((v) => ({
              usuarioId: v.usuarioId,
              usuarioNombre: v.usuarioNombre,
              decision: v.decision,
              condicion: v.condicion,
            })),
          );

          if (
            conteo.resultado === "APROBADO" ||
            conteo.resultado === "APROBADO_CON_CONDICIONES" ||
            conteo.resultado === "RECHAZADO"
          ) {
            return {
              resultado: conteo.resultado,
              condiciones: conteo.condicionesConsolidadas,
              votosAprobar: conteo.votosAprobar,
              votosCondiciones: conteo.votosCondiciones,
              votosRechazar: conteo.votosRechazar,
              cerrarOperacion: conteo.resultado === "RECHAZADO",
              proximaAccion:
                conteo.resultado === "RECHAZADO"
                  ? "Cerrada · rechazada por el comité"
                  : conteo.resultado === "APROBADO_CON_CONDICIONES"
                    ? "Aprobada con condiciones · lista para formalización"
                    : "Aprobada por comité · lista para formalización",
              cerrarSesionSiCompleta: true,
            };
          }

          return {
            resultado: null,
            condiciones: null,
            votosAprobar: conteo.votosAprobar,
            votosCondiciones: conteo.votosCondiciones,
            votosRechazar: conteo.votosRechazar,
            cerrarOperacion: false,
            proximaAccion: null,
            cerrarSesionSiCompleta: false,
          };
        },
      });

      return construirVistaOperacion(actor, op.id);
    },

    async pasarOperacionAFormalizacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      ipAddress?: string | null,
    ): Promise<VistaComiteOperacionDTO> {
      const actor = exigirPortalEquipo(usuario);
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorComite(
          "No se encontró la operación solicitada.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }
      if (!op.fondoId || !puedeGestionarComiteFondo(actor, op.fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para pasar esta operación a formalización.",
          "SIN_PERMISO",
          403,
        );
      }
      if (op.comiteCerradaEn !== null) {
        throw new ErrorComite(
          "La operación fue rechazada por el comité y quedó cerrada.",
          "OPERACION_CERRADA",
          409,
        );
      }
      if (op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO") {
        throw new ErrorComite(
          "La operación ya se encuentra en formalización o desembolso.",
          "OPERACION_YA_APROBADA",
          409,
        );
      }

      const [presentaciones, actas] = await Promise.all([
        repositorio.listarPresentacionesOperacion(op.id),
        repositorio.listarActasOperacion(op.id),
      ]);
      const presentacionActual = presentaciones.find((p) => p.esActual) ?? null;
      const actaVigente = presentacionActual
        ? (actas.find((a) => a.esVigente && a.presentacionId === presentacionActual.id) ?? null)
        : null;

      if (
        !actaVigente ||
        (actaVigente.resultado !== "APROBADO" &&
          actaVigente.resultado !== "APROBADO_CON_CONDICIONES")
      ) {
        throw new ErrorComite(
          "Se requiere un acta de aprobación vigente sobre la presentación actual antes de pasar a formalización.",
          "SIN_APROBACION_VIGENTE",
          409,
        );
      }

      await repositorio.pasarAFormalizacionConAuditoria({
        operacionId: op.id,
        etapaDesde: reloj(),
        proximaAccion: "Iniciar checklist de formalización",
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "OPERACION_PASADA_A_FORMALIZACION",
          entityType: "operacion",
          entityId: op.id,
          metadata: {
            operacionId: op.id,
            fondoId: op.fondoId,
            actaId: actaVigente.id,
            codigoActa: actaVigente.codigoActa,
            presentacionVersion: actaVigente.presentacionVersion,
            resultado: actaVigente.resultado,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      return construirVistaOperacion(actor, op.id);
    },

    async descargarDocumentoComite(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      ipAddress?: string | null,
    ): Promise<{ bytes: Buffer; nombreArchivo: string; mimeType: string; hashSha256: string }> {
      const actor = exigirPortalEquipo(usuario);
      const doc = await repositorio.obtenerDocumentoComitePorId(documentoId);
      if (!doc) {
        throw new ErrorComite(
          "No se encontró la presentación solicitada.",
          "DOCUMENTO_NO_ENCONTRADO",
          404,
        );
      }
      if (!puedeVerComiteFondo(actor, doc.fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para descargar este documento del comité.",
          "SIN_PERMISO",
          403,
        );
      }

      const bytes = await almacenamiento.leer(doc.ruta);
      const hashCalculado = calcularSha256(bytes);

      if (hashCalculado !== doc.hashSha256) {
        await repositorio.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "DOCUMENTO_INTEGRIDAD_INVALIDA",
          entityType: "documento",
          entityId: doc.id,
          metadata: {
            fondoId: doc.fondoId,
            codigoDocumento: doc.codigoDocumento,
            version: doc.version,
            hashEsperado: doc.hashSha256,
            hashCalculado,
          },
          ipAddress: ipAddress ?? null,
        });
        throw new ErrorComite(
          "No se pudo verificar la integridad del archivo almacenado. Se registró el incidente.",
          "INTEGRIDAD_INVALIDA",
          409,
        );
      }

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "DOCUMENTO_DESCARGADO",
        entityType: "documento",
        entityId: doc.id,
        metadata: {
          fondoId: doc.fondoId,
          codigoDocumento: doc.codigoDocumento,
          version: doc.version,
          nombreArchivo: doc.nombreArchivo,
          hashSha256: hashCalculado,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        hashSha256: hashCalculado,
      };
    },

    async descargarActaComite(
      usuario: UsuarioAcceso | null | undefined,
      actaId: string,
      ipAddress?: string | null,
    ): Promise<{ bytes: Buffer; nombreArchivo: string; mimeType: string; hashSha256: string }> {
      const actor = exigirPortalEquipo(usuario);
      const acta = await repositorio.obtenerActaPorId(actaId);
      if (!acta) {
        throw new ErrorComite("No se encontró el acta solicitada.", "ACTA_NO_ENCONTRADA", 404);
      }
      if (!puedeVerComiteFondo(actor, acta.fondoId)) {
        throw new ErrorComite(
          "No tienes permiso para descargar esta acta del comité.",
          "SIN_PERMISO",
          403,
        );
      }

      const html = renderizarActaHtml(mapearActaDTO(acta));
      const bytes = Buffer.from(html, "utf8");
      const hashSha256 = calcularSha256(bytes);

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "COMITE_ACTA_DESCARGADA",
        entityType: "acta_comite",
        entityId: acta.id,
        metadata: {
          operacionId: acta.operacionId,
          fondoId: acta.fondoId,
          codigoActa: acta.codigoActa,
          presentacionVersion: acta.presentacionVersion,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo: `${acta.codigoActa}.html`,
        mimeType: "text/html; charset=utf-8",
        hashSha256,
      };
    },
  };
}

export type ServicioComite = ReturnType<typeof crearServicioComite>;
