import { randomUUID } from "node:crypto";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  calcularSha256,
  normalizarCodigoDocumento,
  validarArchivoDocumento,
  validarSegmentoClave,
} from "../documentos/validacion";
import {
  type ArchivoSubidaEmpresaInput,
  type DependenciasEmpresa,
  type DetalleOperacionEmpresaDTO,
  type EntradaSubirReporteEmpresa,
  ErrorEmpresa,
  type ItemSolicitudEmpresaDTO,
  type ItemSolicitudEmpresaRegistro,
  type OperacionResumenEmpresaDTO,
  type OriginadorVinculadoRegistro,
  type PanelEmpresaDTO,
  type ReporteMensualEmpresaDTO,
  type ReporteMensualEmpresaRegistro,
  type ResultadoDescargaEmpresa,
} from "./types";
import { validarNombreReporte, validarPeriodoMensual } from "./validacion";

function exigirEmpresa(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorEmpresa("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  if (!puede(usuario, "portal:empresa")) {
    throw new ErrorEmpresa(
      "No tienes permiso para acceder al portal de empresas originadoras.",
      "SIN_PERMISO",
      403,
    );
  }
  return usuario;
}

function construirClaveAlmacenamiento(
  fondoId: string,
  codigoDocumento: string,
  extension: string,
): string {
  const fondoSeguro = validarSegmentoClave(fondoId, "destino");
  const codigoSeguro = validarSegmentoClave(codigoDocumento, "documento");
  const extensionSegura = extension.replace(/[^a-z0-9.]/g, "");
  return `documentos/${fondoSeguro}/${codigoSeguro}/${randomUUID()}${extensionSegura}`;
}

function mapearDocumentoDTO(
  doc: {
    id: string;
    nombreArchivo: string;
    mimeType: string;
    tamanoBytes: number;
    version: number;
    createdAt: Date;
  } | null,
) {
  if (!doc) {
    return null;
  }
  return {
    id: doc.id,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
  };
}

function mapearItemDTO(item: ItemSolicitudEmpresaRegistro): ItemSolicitudEmpresaDTO {
  return {
    id: item.id,
    orden: item.orden,
    bloque: item.bloque,
    item: item.item,
    solicitadoEn: item.solicitadoEn.toISOString(),
    entregadoEn: item.entregadoEn ? item.entregadoEn.toISOString() : null,
    estado: item.estado,
    observacion: item.observacion,
    documento: mapearDocumentoDTO(item.documento),
  };
}

function mapearReporteDTO(reporte: ReporteMensualEmpresaRegistro): ReporteMensualEmpresaDTO {
  return {
    id: reporte.id,
    operacionId: reporte.operacionId,
    periodo: reporte.periodo,
    nombre: reporte.nombre,
    estadoRevision: reporte.estadoRevision,
    observacionRevision: reporte.observacionRevision,
    createdAt: reporte.createdAt.toISOString(),
    documento: mapearDocumentoDTO(reporte.documento),
  };
}

export function crearServicioEmpresa(deps: DependenciasEmpresa) {
  const { repositorio, almacenamiento } = deps;
  const reloj = deps.ahora ?? (() => new Date());

  async function resolverOriginadorExclusivo(
    actor: UsuarioAcceso,
  ): Promise<OriginadorVinculadoRegistro | null> {
    // Regla obligatoria: vincular exclusivamente por Originador.usuarioId, nunca por correo.
    return repositorio.obtenerOriginadorPorUsuarioId(actor.id);
  }

  async function exigirOriginadorVinculado(
    actor: UsuarioAcceso,
  ): Promise<OriginadorVinculadoRegistro> {
    const originador = await resolverOriginadorExclusivo(actor);
    if (!originador) {
      throw new ErrorEmpresa(
        "Tu usuario aún no está vinculado a una empresa originadora. Contacta a tu ejecutivo de Lockbridge.",
        "ORIGINADOR_NO_VINCULADO",
        403,
      );
    }
    return originador;
  }

  return {
    async obtenerPanelEmpresa(usuario: UsuarioAcceso | null | undefined): Promise<PanelEmpresaDTO> {
      const actor = exigirEmpresa(usuario);
      const originador = await resolverOriginadorExclusivo(actor);

      if (!originador) {
        return {
          vinculado: false,
          originador: null,
          resumen: {
            totalOperaciones: 0,
            itemsPendientes: 0,
            itemsObservados: 0,
            reportesMensuales: 0,
          },
          operaciones: [],
        };
      }

      const operacionesDb = await repositorio.listarOperacionesPorOriginador(originador.id);

      let totalPendientes = 0;
      let totalObservados = 0;
      let totalReportes = 0;

      const operaciones: OperacionResumenEmpresaDTO[] = operacionesDb.map((op) => {
        const itemsPendientes = op.itemsEstados.filter((e) => e === "PENDIENTE").length;
        const itemsObservados = op.itemsEstados.filter((e) => e === "OBSERVADO").length;
        const itemsEntregados = op.itemsEstados.filter((e) => e === "ENTREGADO").length;
        const itemsAprobados = op.itemsEstados.filter((e) => e === "APROBADO").length;

        totalPendientes += itemsPendientes;
        totalObservados += itemsObservados;
        totalReportes += op.reportesTotal;

        return {
          id: op.id,
          nombre: op.nombre,
          tipo: op.tipo,
          etapa: op.etapa,
          monto: op.monto.toFixed(2),
          moneda: op.moneda,
          cargaHabilitada: op.tieneDestinoCarga,
          itemsPendientes,
          itemsObservados,
          itemsEntregados,
          itemsAprobados,
          reportesTotal: op.reportesTotal,
          updatedAt: op.updatedAt.toISOString(),
        };
      });

      return {
        vinculado: true,
        originador: {
          razonSocial: originador.razonSocial,
          ruc: originador.ruc,
        },
        resumen: {
          totalOperaciones: operaciones.length,
          itemsPendientes: totalPendientes,
          itemsObservados: totalObservados,
          reportesMensuales: totalReportes,
        },
        operaciones,
      };
    },

    async obtenerDetalleOperacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
    ): Promise<DetalleOperacionEmpresaDTO> {
      const actor = exigirEmpresa(usuario);
      const originador = await exigirOriginadorVinculado(actor);
      const op = await repositorio.obtenerOperacionPorId(operacionId);

      if (!op || op.originadorId !== originador.id) {
        throw new ErrorEmpresa(
          "No se encontró la operación solicitada.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      return {
        originador: {
          razonSocial: originador.razonSocial,
          ruc: originador.ruc,
        },
        operacion: {
          id: op.id,
          nombre: op.nombre,
          tipo: op.tipo,
          etapa: op.etapa,
          monto: op.monto.toFixed(2),
          moneda: op.moneda,
          cargaHabilitada: op.fondoId !== null,
          updatedAt: op.updatedAt.toISOString(),
        },
        itemsSolicitud: op.itemsSolicitud.map(mapearItemDTO),
        reportesMensuales: op.reportesOriginador.map(mapearReporteDTO),
      };
    },

    async subirArchivoItemSolicitud(
      usuario: UsuarioAcceso | null | undefined,
      itemId: string,
      archivoInput: ArchivoSubidaEmpresaInput,
      ipAddress?: string | null,
    ): Promise<ItemSolicitudEmpresaDTO> {
      const actor = exigirEmpresa(usuario);
      const originador = await exigirOriginadorVinculado(actor);
      const registro = await repositorio.obtenerItemPorId(itemId);

      if (!registro) {
        throw new ErrorEmpresa("El ítem solicitado no existe.", "ITEM_NO_ENCONTRADO", 404);
      }

      if (registro.operacion.originadorId !== originador.id) {
        throw new ErrorEmpresa(
          "No tienes permiso para subir archivos en esta operación.",
          "SIN_PERMISO",
          403,
        );
      }

      if (registro.estado === "APROBADO") {
        throw new ErrorEmpresa(
          "Este ítem ya fue aprobado y no admite nuevos archivos.",
          "ITEM_APROBADO",
          409,
        );
      }

      if (!registro.operacion.fondoId) {
        throw new ErrorEmpresa(
          "Esta operación aún no tiene habilitada la carga de archivos. Contacta a tu ejecutivo de Lockbridge.",
          "CARGA_NO_HABILITADA",
          400,
        );
      }

      const archivo = validarArchivoDocumento(archivoInput);
      const hashSha256 = calcularSha256(archivo.buffer);
      const destinoId = registro.operacion.fondoId;
      const reemplazaMismoDestino =
        registro.documento !== null && registro.documento.fondoId === destinoId;
      const sufijo =
        registro.documento !== null && registro.documento.fondoId !== destinoId
          ? `-${randomUUID().slice(0, 6)}`
          : "";
      const codigoDocumento = reemplazaMismoDestino
        ? registro.documento!.codigoDocumento
        : normalizarCodigoDocumento(
            `sol-${registro.operacion.id.slice(-10)}-item-${registro.orden}${sufijo}`,
            registro.item,
          );
      const ruta = construirClaveAlmacenamiento(destinoId, codigoDocumento, archivo.extension);

      await almacenamiento.guardar(ruta, archivo.buffer, archivo.mimeType);

      const ahora = reloj();
      const actualizado = await repositorio.guardarDocumentoItemSolicitud({
        itemId: registro.id,
        operacionId: registro.operacion.id,
        entregadoEn: ahora,
        avanzarAInformacion: registro.operacion.etapa === "PROSPECTO",
        documento: {
          fondoId: destinoId,
          codigoDocumento,
          tipo: "OTRO",
          nombre: `${registro.item} · ${registro.operacion.nombre}`,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          tamanoBytes: archivo.tamanoBytes,
          ruta,
          hashSha256,
          subidoPorId: actor.id,
          subidoPorCorreo: actor.email ?? "",
          reemplazaDocumentoId: reemplazaMismoDestino ? registro.documento!.id : null,
          version: reemplazaMismoDestino ? registro.documento!.version + 1 : 1,
        },
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "EMPRESA_ITEM_DOCUMENTO_SUBIDO",
          entityType: "operacion",
          entityId: registro.operacion.id,
          metadata: {
            operacionId: registro.operacion.id,
            originadorId: originador.id,
            itemId: registro.id,
            item: registro.item,
            nombreArchivo: archivo.nombreArchivo,
            tamanoBytes: archivo.tamanoBytes,
            visibleParaInversionistas: false,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      return mapearItemDTO(actualizado);
    },

    async subirReporteMensual(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaSubirReporteEmpresa,
      ipAddress?: string | null,
    ): Promise<ReporteMensualEmpresaDTO> {
      const actor = exigirEmpresa(usuario);
      const originador = await exigirOriginadorVinculado(actor);
      const op = await repositorio.obtenerOperacionPorId(operacionId);

      if (!op || op.originadorId !== originador.id) {
        throw new ErrorEmpresa(
          "No tienes permiso para subir reportes en esta operación.",
          "SIN_PERMISO",
          403,
        );
      }

      if (!op.fondoId) {
        throw new ErrorEmpresa(
          "Esta operación aún no tiene habilitada la carga de reportes. Contacta a tu ejecutivo de Lockbridge.",
          "CARGA_NO_HABILITADA",
          400,
        );
      }

      const periodo = validarPeriodoMensual(input.periodo);
      const nombre = validarNombreReporte(input.nombre);
      const archivo = validarArchivoDocumento(input.archivo);
      const hashSha256 = calcularSha256(archivo.buffer);
      const codigoDocumento = normalizarCodigoDocumento(undefined, `rep-${periodo}-${nombre}`);
      const ruta = construirClaveAlmacenamiento(op.fondoId, codigoDocumento, archivo.extension);

      await almacenamiento.guardar(ruta, archivo.buffer, archivo.mimeType);

      const subidoPorNombre = actor.nombre?.trim() || originador.razonSocial;

      const reporte = await repositorio.crearReporteMensual({
        operacionId: op.id,
        periodo,
        nombre,
        subidoPorId: actor.id,
        subidoPorNombre,
        documento: {
          fondoId: op.fondoId,
          codigoDocumento,
          tipo: "REPORTE",
          nombre: `${nombre} (${periodo})`,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          tamanoBytes: archivo.tamanoBytes,
          ruta,
          hashSha256,
          subidoPorId: actor.id,
          subidoPorCorreo: actor.email ?? "",
        },
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "EMPRESA_REPORTE_MENSUAL_SUBIDO",
          entityType: "reporte_originador",
          entityId: null,
          metadata: {
            operacionId: op.id,
            originadorId: originador.id,
            periodo,
            nombre,
            estadoRevision: "POR_REVISAR",
            visibleParaInversionistas: false,
            nombreArchivo: archivo.nombreArchivo,
            tamanoBytes: archivo.tamanoBytes,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      return mapearReporteDTO(reporte);
    },

    async descargarDocumentoPropio(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaEmpresa> {
      const actor = exigirEmpresa(usuario);
      const originador = await exigirOriginadorVinculado(actor);
      const doc = await repositorio.obtenerDocumentoPropio(documentoId, originador.id);

      if (!doc) {
        throw new ErrorEmpresa(
          "No se encontró el archivo solicitado.",
          "DOCUMENTO_NO_ENCONTRADO",
          404,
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
            originadorId: originador.id,
            codigoDocumento: doc.codigoDocumento,
            hashEsperado: doc.hashSha256,
            hashCalculado,
          },
          ipAddress: ipAddress ?? null,
        });
        throw new ErrorEmpresa(
          "La integridad del archivo no coincide con el registro original.",
          "INTEGRIDAD_INVALIDA",
          500,
        );
      }

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "EMPRESA_DOCUMENTO_DESCARGADO",
        entityType: "documento",
        entityId: doc.id,
        metadata: {
          originadorId: originador.id,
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
  };
}

export type ServicioEmpresa = ReturnType<typeof crearServicioEmpresa>;
