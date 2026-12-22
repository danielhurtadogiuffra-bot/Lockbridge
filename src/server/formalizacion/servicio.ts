import { randomUUID } from "node:crypto";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  DESCRIPCION_TIPO_OPERACION_FORMALIZACION,
  ErrorFormalizacion,
  TEXTO_DESEMBOLSO_BLOQUEADO,
  TEXTO_EN_SUPERVISION,
  calcularProgresoFormalizacion,
  coincidePlantillaChecklist,
  evaluarEstadoFormalizacionOperacion,
  obtenerPlantillaFormalizacion,
  puedeAccederModuloFormalizacion,
  puedeEditarFormalizacionFondo,
  puedeVerFormalizacionFondo,
  validarCoherenciaCuentaYMoneda,
  validarEstadoItemFormalizacion,
  validarFechaFormalizacion,
  validarMonedaDesembolso,
  validarMontoDesembolsoDecimal,
  validarTextoFormalizacion,
  validarViaFormalizacion,
} from "../../lib/formalizacion";
import {
  calcularSha256,
  normalizarCodigoDocumento,
  validarArchivoDocumento,
  validarSegmentoClave,
} from "../documentos/validacion";
import type {
  CuentaBancariaFondoDTO,
  DependenciasFormalizacion,
  DesembolsoDTO,
  EntradaActualizarItem,
  EntradaCitaNotaria,
  EntradaRegistrarDesembolso,
  EntradaSubirDocumentoItem,
  ExpedienteFormalizacionDTO,
  ItemFormalizacionDTO,
  ItemFormalizacionRegistro,
  OperacionFormalizacionRegistro,
  OperacionResumenFormalizacionDTO,
  PanelFormalizacionDTO,
  VistaFormalizacionOperacionDTO,
} from "./types";

function exigirAutenticado(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorFormalizacion("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  return usuario;
}

function exigirAccesoModulo(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  const actor = exigirAutenticado(usuario);
  if (!puedeAccederModuloFormalizacion(actor)) {
    throw new ErrorFormalizacion(
      "No tienes permiso para acceder al módulo de formalización.",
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

function tieneActaAprobatoria(op: OperacionFormalizacionRegistro): boolean {
  if (!op.actaVigente) {
    return false;
  }
  return (
    op.actaVigente.resultado === "APROBADO" ||
    op.actaVigente.resultado === "APROBADO_CON_CONDICIONES"
  );
}

function exigirPuedeVerOperacion(actor: UsuarioAcceso, op: OperacionFormalizacionRegistro): void {
  if (!op.fondoId) {
    if (actor.rol === "ADMIN") {
      return;
    }
    throw new ErrorFormalizacion(
      "No tienes permiso para consultar una operación sin fondo asignado.",
      "SIN_PERMISO",
      403,
    );
  }
  if (!puedeVerFormalizacionFondo(actor, op.fondoId)) {
    throw new ErrorFormalizacion(
      "No tienes permiso para consultar la formalización de este fondo.",
      "SIN_PERMISO",
      403,
    );
  }
}

function exigirPuedeEditarOperacion(
  actor: UsuarioAcceso,
  op: OperacionFormalizacionRegistro,
): string {
  if (!op.fondoId) {
    throw new ErrorFormalizacion(
      "Asigna un fondo destino antes de modificar la formalización.",
      "SIN_FONDO",
      409,
    );
  }
  if (!puedeEditarFormalizacionFondo(actor, op.fondoId)) {
    throw new ErrorFormalizacion(
      "Tu rol tiene acceso de solo lectura o no está asignado a este fondo.",
      "SIN_PERMISO",
      403,
    );
  }
  const estado = evaluarEstadoFormalizacionOperacion({
    fondoId: op.fondoId,
    etapa: op.etapa,
    desembolsado: op.desembolso !== null,
    tieneActaAprobatoria: tieneActaAprobatoria(op),
  });
  if (!estado.habilitadaParaEditar) {
    throw new ErrorFormalizacion(
      estado.motivoSoloLectura ?? "La formalización no está habilitada para edición.",
      op.desembolso || op.etapa === "DESEMBOLSADO" ? "YA_DESEMBOLSADO" : "ETAPA_NO_HABILITADA",
      409,
    );
  }
  return op.fondoId;
}

function construirClaveDocumentoFormalizacion(
  fondoId: string,
  operacionId: string,
  extension: string,
): string {
  const fondoSeguro = validarSegmentoClave(fondoId, "fondo");
  const opSeguro = validarSegmentoClave(operacionId, "operacion");
  const extSegura = extension.replace(/[^a-z0-9.]/g, "");
  return `documentos/${fondoSeguro}/formalizacion-${opSeguro}/${randomUUID()}${extSegura}`;
}

function mapearItemDTO(item: ItemFormalizacionRegistro): ItemFormalizacionDTO {
  return {
    id: item.id,
    operacionId: item.operacionId,
    orden: item.orden,
    nombre: item.nombre,
    firmantes: item.firmantes,
    via: item.via,
    esOpcional: item.esOpcional,
    estado: item.estado,
    documentoId: item.documentoId,
    notas: item.notas,
    actualizadoPorCorreo: item.actualizadoPorCorreo,
    updatedAt: item.updatedAt.toISOString(),
    documento: item.documento
      ? {
          id: item.documento.id,
          fondoId: item.documento.fondoId,
          nombre: item.documento.nombre,
          nombreArchivo: item.documento.nombreArchivo,
          mimeType: item.documento.mimeType,
          tamanoBytes: item.documento.tamanoBytes,
          version: item.documento.version,
          hashSha256: item.documento.hashSha256,
          createdAt: item.documento.createdAt.toISOString(),
        }
      : null,
  };
}

function mapearExpedienteDTO(
  expediente: OperacionFormalizacionRegistro["expedienteFormalizacion"],
): ExpedienteFormalizacionDTO | null {
  if (!expediente) {
    return null;
  }
  return {
    notariaNombre: expediente.notariaNombre,
    citaNotariaFecha: expediente.citaNotariaFecha
      ? expediente.citaNotariaFecha.toISOString()
      : null,
    citaNotariaFirmantes: expediente.citaNotariaFirmantes,
    citaNotariaNotas: expediente.citaNotariaNotas,
    actualizadoPorCorreo: expediente.actualizadoPorCorreo,
    updatedAt: expediente.updatedAt.toISOString(),
  };
}

function mapearDesembolsoDTO(
  desembolso: OperacionFormalizacionRegistro["desembolso"],
): DesembolsoDTO | null {
  if (!desembolso) {
    return null;
  }
  return {
    id: desembolso.id,
    operacionId: desembolso.operacionId,
    cuentaFondoId: desembolso.cuentaFondoId,
    cuentaFondo: desembolso.cuentaFondo,
    fecha: desembolso.fecha.toISOString(),
    monto: desembolso.monto.toFixed(2),
    moneda: desembolso.moneda,
    referenciaBancaria: desembolso.referenciaBancaria,
    notas: desembolso.notas,
    registradoPorCorreo: desembolso.registradoPorCorreo,
    createdAt: desembolso.createdAt.toISOString(),
  };
}

function mapearResumenOperacion(
  op: OperacionFormalizacionRegistro,
): OperacionResumenFormalizacionDTO {
  const progreso =
    op.itemsFormalizacion.length > 0
      ? calcularProgresoFormalizacion(op.itemsFormalizacion)
      : calcularProgresoFormalizacion(
          obtenerPlantillaFormalizacion(op.tipo).map((item) => ({
            nombre: item.nombre,
            estado: "PENDIENTE",
            esOpcional: item.esOpcional,
          })),
        );
  return {
    id: op.id,
    fondoId: op.fondoId ?? "",
    nombre: op.nombre,
    tipo: op.tipo,
    monto: op.monto.toFixed(2),
    moneda: op.moneda,
    estado: op.estado,
    etapa: op.etapa,
    proximaAccion: op.proximaAccion,
    originadorNombre: op.originadorNombre,
    itemsCompletos: progreso.completos,
    itemsTotal: progreso.total,
    todosCompletos: progreso.todosCompletos,
    desembolsado: op.desembolso !== null || op.etapa === "DESEMBOLSADO",
    citaNotariaFecha: op.expedienteFormalizacion?.citaNotariaFecha
      ? op.expedienteFormalizacion.citaNotariaFecha.toISOString()
      : null,
  };
}

export function crearServicioFormalizacion(deps: DependenciasFormalizacion) {
  const { repositorio, almacenamiento } = deps;
  const ahora = deps.ahora ?? (() => new Date());

  async function sincronizarChecklistSiAplica(
    op: OperacionFormalizacionRegistro,
  ): Promise<{ operacion: OperacionFormalizacionRegistro; alertaCambioTipo: string | null }> {
    if (op.desembolso || op.etapa === "DESEMBOLSADO") {
      return { operacion: op, alertaCambioTipo: null };
    }

    const plantilla = obtenerPlantillaFormalizacion(op.tipo);
    const itemsPlantilla = plantilla.map((item) => ({
      ...item,
      estado: "PENDIENTE" as const,
    }));

    if (op.itemsFormalizacion.length === 0) {
      await repositorio.inicializarChecklistSiVacio(op.id, itemsPlantilla);
      const actualizada = await repositorio.obtenerOperacionPorId(op.id);
      return { operacion: actualizada ?? op, alertaCambioTipo: null };
    }

    const chequeo = coincidePlantillaChecklist(op.itemsFormalizacion, plantilla);
    if (chequeo.coincide) {
      return { operacion: op, alertaCambioTipo: null };
    }

    if (!chequeo.tieneAvance) {
      await repositorio.reemplazarChecklistSiSinAvance(op.id, itemsPlantilla);
      const actualizada = await repositorio.obtenerOperacionPorId(op.id);
      return { operacion: actualizada ?? op, alertaCambioTipo: null };
    }

    return {
      operacion: op,
      alertaCambioTipo:
        "El tipo de operación cambió después de iniciar la formalización. Se conservan los ítems con avances o documentos adjuntos para revisión manual.",
    };
  }

  function construirVista(
    actor: UsuarioAcceso,
    op: OperacionFormalizacionRegistro,
    cuentasFondo: CuentaBancariaFondoDTO[],
    alertaCambioTipo: string | null,
  ): VistaFormalizacionOperacionDTO {
    const puedeEditarPorRol = op.fondoId ? puedeEditarFormalizacionFondo(actor, op.fondoId) : false;
    const evaluacion = evaluarEstadoFormalizacionOperacion({
      fondoId: op.fondoId,
      etapa: op.etapa,
      desembolsado: op.desembolso !== null,
      tieneActaAprobatoria: tieneActaAprobatoria(op),
    });
    const progreso = calcularProgresoFormalizacion(op.itemsFormalizacion);
    const desembolsado = op.desembolso !== null || op.etapa === "DESEMBOLSADO";

    return {
      operacion: {
        id: op.id,
        fondoId: op.fondoId,
        fondoCodigo: op.fondo?.codigo ?? null,
        fondoNombre: op.fondo?.nombre ?? null,
        nombre: op.nombre,
        tipo: op.tipo,
        monto: op.monto.toFixed(2),
        moneda: op.moneda,
        estado: op.estado,
        etapa: op.etapa,
        proximaAccion: op.proximaAccion,
        originadorNombre: op.originadorNombre,
      },
      descripcionTipo: DESCRIPCION_TIPO_OPERACION_FORMALIZACION[op.tipo],
      puedeEditarPorRol,
      habilitadaParaEditar: evaluacion.habilitadaParaEditar,
      puedeEditar: puedeEditarPorRol && evaluacion.habilitadaParaEditar,
      motivoSoloLectura: evaluacion.motivoSoloLectura,
      alertaCambioTipo,
      estadoSupervision: desembolsado ? TEXTO_EN_SUPERVISION : null,
      progreso,
      items: op.itemsFormalizacion.map(mapearItemDTO),
      expediente: mapearExpedienteDTO(op.expedienteFormalizacion),
      desembolso: mapearDesembolsoDTO(op.desembolso),
      cuentasFondo,
      actaVigente: op.actaVigente
        ? {
            id: op.actaVigente.id,
            codigoActa: op.actaVigente.codigoActa,
            resultado: op.actaVigente.resultado,
            condiciones: op.actaVigente.condiciones,
            emitidaEn: op.actaVigente.emitidaEn.toISOString(),
          }
        : null,
    };
  }

  async function cargarVistaInterna(
    actor: UsuarioAcceso,
    op: OperacionFormalizacionRegistro,
  ): Promise<VistaFormalizacionOperacionDTO> {
    const { operacion: sincronizada, alertaCambioTipo } = await sincronizarChecklistSiAplica(op);
    const cuentasFondo = sincronizada.fondoId
      ? await repositorio.listarCuentasPorFondo(sincronizada.fondoId)
      : [];
    return construirVista(actor, sincronizada, cuentasFondo, alertaCambioTipo);
  }

  async function obtenerVistaFormalizacionOperacion(
    usuario: UsuarioAcceso | null | undefined,
    operacionId: string,
  ): Promise<VistaFormalizacionOperacionDTO> {
    const actor = exigirAccesoModulo(usuario);
    const op = await repositorio.obtenerOperacionPorId(operacionId);
    if (!op) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    exigirPuedeVerOperacion(actor, op);
    return cargarVistaInterna(actor, op);
  }

  async function listarPanelFormalizacion(
    usuario: UsuarioAcceso | null | undefined,
    fondoIdFiltro?: string | null,
    operacionIdFiltro?: string | null,
  ): Promise<PanelFormalizacionDTO> {
    const actor = exigirAccesoModulo(usuario);
    const fondosVisibles = obtenerFondosVisibles(actor);
    const fondos = await repositorio.listarFondos(fondosVisibles);

    const filtroLimpio = fondoIdFiltro?.trim() || null;
    if (filtroLimpio && !fondos.some((f) => f.id === filtroLimpio)) {
      throw new ErrorFormalizacion(
        "No tienes permiso para acceder al fondo seleccionado o no existe.",
        "FONDO_NO_AUTORIZADO",
        403,
      );
    }

    const fondoActivo =
      (filtroLimpio ? fondos.find((f) => f.id === filtroLimpio) : undefined) ??
      fondos.find((f) => f.enFormalizacion > 0) ??
      fondos[0] ??
      null;

    if (!fondoActivo) {
      return {
        usuario: {
          id: actor.id,
          nombre: actor.nombre ?? actor.email ?? "Usuario",
          email: actor.email ?? "",
          rol: actor.rol,
          soloLectura: actor.rol !== "ADMIN" && actor.rol !== "INVERSIONES",
        },
        fondos,
        fondoActivoId: null,
        operacionesFondo: [],
        operacionActivaId: null,
        vistaActiva: null,
      };
    }

    const operaciones = await repositorio.listarOperacionesPorFondo(fondoActivo.id);
    const opActiva =
      (operacionIdFiltro
        ? operaciones.find((op) => op.id === operacionIdFiltro.trim())
        : undefined) ??
      operaciones.find((op) => op.etapa === "FORMALIZACION") ??
      operaciones[0] ??
      null;

    const vistaActiva = opActiva ? await cargarVistaInterna(actor, opActiva) : null;
    const operacionesResumen = operaciones.map((op) => {
      if (vistaActiva && op.id === vistaActiva.operacion.id) {
        return {
          ...mapearResumenOperacion(op),
          itemsCompletos: vistaActiva.progreso.completos,
          itemsTotal: vistaActiva.progreso.total,
          todosCompletos: vistaActiva.progreso.todosCompletos,
        };
      }
      return mapearResumenOperacion(op);
    });

    return {
      usuario: {
        id: actor.id,
        nombre: actor.nombre ?? actor.email ?? "Usuario",
        email: actor.email ?? "",
        rol: actor.rol,
        soloLectura: !puedeEditarFormalizacionFondo(actor, fondoActivo.id),
      },
      fondos,
      fondoActivoId: fondoActivo.id,
      operacionesFondo: operacionesResumen,
      operacionActivaId: opActiva?.id ?? null,
      vistaActiva,
    };
  }

  async function actualizarItemFormalizacion(
    usuario: UsuarioAcceso | null | undefined,
    itemId: string,
    input: EntradaActualizarItem,
  ): Promise<VistaFormalizacionOperacionDTO> {
    const actor = exigirAccesoModulo(usuario);
    const hallazgo = await repositorio.obtenerItemConOperacion(itemId);
    if (!hallazgo) {
      throw new ErrorFormalizacion(
        "El ítem de formalización indicado no existe.",
        "ITEM_NO_ENCONTRADO",
        404,
      );
    }

    const { item, operacion } = hallazgo;
    exigirPuedeEditarOperacion(actor, operacion);

    const estadoNuevo =
      input.estado !== undefined
        ? validarEstadoItemFormalizacion(input.estado, item.esOpcional)
        : item.estado;
    const viaNueva = input.via !== undefined ? validarViaFormalizacion(input.via) : item.via;
    const firmantesNuevo =
      input.firmantes !== undefined
        ? (validarTextoFormalizacion(input.firmantes, "firmantes o responsable", {
            min: 2,
            max: 160,
            requerido: true,
          }) as string)
        : item.firmantes;
    const notasNueva =
      input.notas !== undefined
        ? validarTextoFormalizacion(input.notas, "notas", {
            min: 1,
            max: 600,
            requerido: false,
          })
        : item.notas;

    await repositorio.actualizarItem(
      {
        itemId: item.id,
        estado: estadoNuevo,
        via: viaNueva,
        firmantes: firmantesNuevo,
        notas: notasNueva,
        actualizadoPorId: actor.id,
        actualizadoPorCorreo: actor.email ?? actor.id,
      },
      {
        actorId: actor.id,
        actorEmail: actor.email ?? actor.id,
        action: "FORMALIZACION_ITEM_ACTUALIZADO",
        entityType: "Operacion",
        entityId: operacion.id,
        ipAddress: input.ipAddress ?? null,
        metadata: {
          itemId: item.id,
          itemNombre: item.nombre,
          estadoAnterior: item.estado,
          estadoNuevo,
          viaAnterior: item.via,
          viaNueva,
          firmantesAnterior: item.firmantes,
          firmantesNuevo,
          notasActualizadas: notasNueva !== item.notas,
        },
      },
    );

    const opActualizada = await repositorio.obtenerOperacionPorId(operacion.id);
    if (!opActualizada) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    return cargarVistaInterna(actor, opActualizada);
  }

  async function subirDocumentoItemFormalizacion(
    usuario: UsuarioAcceso | null | undefined,
    itemId: string,
    input: EntradaSubirDocumentoItem,
  ): Promise<VistaFormalizacionOperacionDTO> {
    const actor = exigirAccesoModulo(usuario);
    const hallazgo = await repositorio.obtenerItemConOperacion(itemId);
    if (!hallazgo) {
      throw new ErrorFormalizacion(
        "El ítem de formalización indicado no existe.",
        "ITEM_NO_ENCONTRADO",
        404,
      );
    }

    const { item, operacion } = hallazgo;
    const fondoId = exigirPuedeEditarOperacion(actor, operacion);

    const validado = validarArchivoDocumento({
      nombreArchivo: input.nombreArchivo,
      mimeType: input.mimeType,
      contenido: input.contenido,
    });

    const clave = construirClaveDocumentoFormalizacion(fondoId, operacion.id, validado.extension);
    const hashSha256 = calcularSha256(validado.buffer);
    const codigoDocumento = normalizarCodigoDocumento(
      `form-${operacion.id.slice(-16)}-${item.orden}`,
      item.nombre,
    );

    await almacenamiento.guardar(clave, validado.buffer, validado.mimeType);

    await repositorio.adjuntarDocumentoItem(
      {
        itemId: item.id,
        fondoId,
        codigoDocumento,
        nombreDocumento: `${item.nombre} · ${operacion.nombre}`.slice(0, 160),
        nombreArchivo: validado.nombreArchivo,
        mimeType: validado.mimeType,
        tamanoBytes: validado.tamanoBytes,
        ruta: clave,
        hashSha256,
        subidoPorId: actor.id,
        subidoPorCorreo: actor.email ?? actor.id,
      },
      {
        actorId: actor.id,
        actorEmail: actor.email ?? actor.id,
        action: "FORMALIZACION_ITEM_DOCUMENTO_SUBIDO",
        entityType: "Operacion",
        entityId: operacion.id,
        ipAddress: input.ipAddress ?? null,
        metadata: {
          itemId: item.id,
          itemNombre: item.nombre,
          nombreArchivo: validado.nombreArchivo,
          mimeType: validado.mimeType,
          tamanoBytes: validado.tamanoBytes,
          hashSha256,
        },
      },
    );

    const opActualizada = await repositorio.obtenerOperacionPorId(operacion.id);
    if (!opActualizada) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    return cargarVistaInterna(actor, opActualizada);
  }

  async function descargarDocumentoFormalizacion(
    usuario: UsuarioAcceso | null | undefined,
    documentoId: string,
    ipAddress?: string | null,
  ): Promise<{
    bytes: Buffer;
    nombreArchivo: string;
    mimeType: string;
    hashSha256: string;
  }> {
    const actor = exigirAccesoModulo(usuario);
    const registro = await repositorio.obtenerDocumentoFormalizacion(documentoId);
    if (!registro) {
      throw new ErrorFormalizacion(
        "El documento de formalización solicitado no existe.",
        "DOCUMENTO_NO_ENCONTRADO",
        404,
      );
    }
    if (!puedeVerFormalizacionFondo(actor, registro.documento.fondoId)) {
      throw new ErrorFormalizacion(
        "No tienes permiso para descargar documentos de este fondo.",
        "SIN_PERMISO",
        403,
      );
    }

    const bytes = await almacenamiento.leer(registro.documento.ruta);
    await repositorio.registrarAuditoria({
      actorId: actor.id,
      actorEmail: actor.email ?? actor.id,
      action: "FORMALIZACION_DOCUMENTO_DESCARGADO",
      entityType: "Operacion",
      entityId: registro.operacionId,
      ipAddress: ipAddress ?? null,
      metadata: {
        documentoId: registro.documento.id,
        nombreArchivo: registro.documento.nombreArchivo,
        version: registro.documento.version,
      },
    });

    return {
      bytes,
      nombreArchivo: registro.documento.nombreArchivo,
      mimeType: registro.documento.mimeType,
      hashSha256: registro.documento.hashSha256,
    };
  }

  async function programarCitaNotaria(
    usuario: UsuarioAcceso | null | undefined,
    operacionId: string,
    input: EntradaCitaNotaria,
  ): Promise<VistaFormalizacionOperacionDTO> {
    const actor = exigirAccesoModulo(usuario);
    const op = await repositorio.obtenerOperacionPorId(operacionId);
    if (!op) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    exigirPuedeEditarOperacion(actor, op);

    const notariaNombre = validarTextoFormalizacion(input.notariaNombre, "notaría", {
      min: 2,
      max: 160,
      requerido: true,
    }) as string;
    const citaNotariaFecha = validarFechaFormalizacion(
      input.citaNotariaFecha,
      "fecha y hora de la cita en notaría",
    );
    const citaNotariaFirmantes = validarTextoFormalizacion(
      input.citaNotariaFirmantes,
      "firmantes",
      {
        min: 3,
        max: 400,
        requerido: true,
      },
    ) as string;
    const citaNotariaNotas = validarTextoFormalizacion(input.citaNotariaNotas, "notas", {
      min: 1,
      max: 600,
      requerido: false,
    });

    await repositorio.guardarCitaNotaria(
      {
        operacionId: op.id,
        notariaNombre,
        citaNotariaFecha,
        citaNotariaFirmantes,
        citaNotariaNotas,
        actualizadoPorId: actor.id,
        actualizadoPorCorreo: actor.email ?? actor.id,
      },
      {
        actorId: actor.id,
        actorEmail: actor.email ?? actor.id,
        action: "FORMALIZACION_CITA_NOTARIA_GUARDADA",
        entityType: "Operacion",
        entityId: op.id,
        ipAddress: input.ipAddress ?? null,
        metadata: {
          notariaNombre,
          citaNotariaFecha: citaNotariaFecha.toISOString(),
          citaNotariaFirmantes,
          tieneNotas: Boolean(citaNotariaNotas),
        },
      },
    );

    const opActualizada = await repositorio.obtenerOperacionPorId(op.id);
    if (!opActualizada) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    return cargarVistaInterna(actor, opActualizada);
  }

  async function registrarDesembolso(
    usuario: UsuarioAcceso | null | undefined,
    operacionId: string,
    input: EntradaRegistrarDesembolso,
  ): Promise<VistaFormalizacionOperacionDTO> {
    const actor = exigirAccesoModulo(usuario);
    const opInicial = await repositorio.obtenerOperacionPorId(operacionId);
    if (!opInicial) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    const fondoId = exigirPuedeEditarOperacion(actor, opInicial);

    const { operacion: op } = await sincronizarChecklistSiAplica(opInicial);
    if (op.desembolso) {
      throw new ErrorFormalizacion(
        "Esta operación ya cuenta con un desembolso registrado.",
        "DESEMBOLSO_DUPLICADO",
        409,
      );
    }

    const progreso = calcularProgresoFormalizacion(op.itemsFormalizacion);
    if (!progreso.todosCompletos) {
      throw new ErrorFormalizacion(
        `${TEXTO_DESEMBOLSO_BLOQUEADO}. Aún faltan ${progreso.pendientes} ${progreso.pendientes === 1 ? "ítem" : "ítems"} por completar.`,
        "CHECKLIST_INCOMPLETO",
        409,
      );
    }

    const cuentaFondoId = validarTextoFormalizacion(
      input.cuentaFondoId,
      "cuenta bancaria del fondo",
      {
        min: 1,
        max: 120,
        requerido: true,
      },
    ) as string;
    const fecha = validarFechaFormalizacion(input.fecha, "fecha de desembolso");
    const monto = validarMontoDesembolsoDecimal(input.monto);
    const moneda = validarMonedaDesembolso(input.moneda);
    const referenciaBancaria = validarTextoFormalizacion(
      input.referenciaBancaria,
      "referencia bancaria",
      {
        min: 1,
        max: 120,
        requerido: false,
      },
    );
    const notas = validarTextoFormalizacion(input.notas, "notas", {
      min: 1,
      max: 600,
      requerido: false,
    });

    const cuentaFondo = await repositorio.obtenerCuentaFondoPorId(cuentaFondoId);
    validarCoherenciaCuentaYMoneda({
      fondoId,
      monedaOperacion: op.moneda,
      monedaDesembolso: moneda,
      cuentaFondo,
    });

    const instante = ahora();
    await repositorio.registrarDesembolso(
      {
        operacionId: op.id,
        fondoId,
        cuentaFondoId,
        fecha,
        monto,
        moneda,
        referenciaBancaria,
        notas,
        registradoPorId: actor.id,
        registradoPorCorreo: actor.email ?? actor.id,
        ahora: instante,
        proximaAccion: TEXTO_EN_SUPERVISION,
      },
      {
        actorId: actor.id,
        actorEmail: actor.email ?? actor.id,
        action: "DESEMBOLSO_REGISTRADO",
        entityType: "Operacion",
        entityId: op.id,
        ipAddress: input.ipAddress ?? null,
        metadata: {
          cuentaFondoId,
          cuentaNumeroEnmascarado: cuentaFondo?.numeroEnmascarado ?? null,
          fecha: fecha.toISOString(),
          monto: monto.toFixed(2),
          moneda,
          referenciaBancaria,
          etapaAnterior: op.etapa,
          etapaNueva: "DESEMBOLSADO",
          estadoNuevo: "VIGENTE",
          proximaAccion: TEXTO_EN_SUPERVISION,
        },
      },
    );

    const opActualizada = await repositorio.obtenerOperacionPorId(op.id);
    if (!opActualizada) {
      throw new ErrorFormalizacion("Operación no encontrada.", "OPERACION_NO_ENCONTRADA", 404);
    }
    return cargarVistaInterna(actor, opActualizada);
  }

  return {
    listarPanelFormalizacion,
    obtenerVistaFormalizacionOperacion,
    actualizarItemFormalizacion,
    subirDocumentoItemFormalizacion,
    descargarDocumentoFormalizacion,
    programarCitaNotaria,
    registrarDesembolso,
  };
}

export type ServicioFormalizacion = ReturnType<typeof crearServicioFormalizacion>;
