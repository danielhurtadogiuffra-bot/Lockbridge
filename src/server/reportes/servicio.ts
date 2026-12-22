import { createHash, randomUUID } from "node:crypto";
import { debeConfigurarSegundoFactor, puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  ANIO_MAXIMO_REPORTE,
  ANIO_MINIMO_REPORTE,
  CATALOGO_REPORTES_XLSX,
  construirBorradorMemoriaAnual,
  construirFilasPagos,
  construirFilasParticipes,
  construirFilasValorCuota,
  ErrorReporte,
  FORMATOS_SMV_PENDIENTES,
  generarDocxMemoriaAnual,
  generarXlsxReporte,
  MIME_DOCX,
  MIME_XLSX,
  REPORTES_XLSX_TIPOS,
  type ReporteXlsxTipo,
} from "../../lib/reportes";
import type {
  DependenciasReportes,
  FondoResumenReporteDTO,
  MemoriaPublicadaDTO,
  ResultadoDescargaReporte,
  ResumenExportableDTO,
  VistaReportesFondoDTO,
} from "./types";

const SET_TIPOS_XLSX = new Set<string>(REPORTES_XLSX_TIPOS);

function calcularSha256(contenido: Buffer): string {
  return createHash("sha256").update(contenido).digest("hex");
}

function obtenerAnioPorDefecto(): number {
  const anio = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
  }).format(new Date());
  const parsed = Number.parseInt(anio, 10);
  if (Number.isInteger(parsed) && parsed >= ANIO_MINIMO_REPORTE && parsed <= ANIO_MAXIMO_REPORTE) {
    return parsed;
  }
  return 2026;
}

export function validarAnioReporte(valorCrudo: unknown): number {
  if (valorCrudo === undefined || valorCrudo === null || String(valorCrudo).trim() === "") {
    return obtenerAnioPorDefecto();
  }
  const texto = String(valorCrudo).trim();
  if (!/^\d{4}$/.test(texto)) {
    throw new ErrorReporte("VALIDACION", "Indica un año válido de 4 dígitos.");
  }
  const anio = Number.parseInt(texto, 10);
  if (anio < ANIO_MINIMO_REPORTE || anio > ANIO_MAXIMO_REPORTE) {
    throw new ErrorReporte(
      "VALIDACION",
      `El año debe estar entre ${ANIO_MINIMO_REPORTE} y ${ANIO_MAXIMO_REPORTE}.`,
    );
  }
  return anio;
}

export function validarTipoReporteXlsx(valorCrudo: unknown): ReporteXlsxTipo {
  const texto = typeof valorCrudo === "string" ? valorCrudo.trim() : "";
  if (!SET_TIPOS_XLSX.has(texto)) {
    throw new ErrorReporte(
      "VALIDACION",
      "El tipo de reporte solicitado no es válido. Opciones: participes, valor_cuota, pagos o resultado_operativo.",
    );
  }
  return texto as ReporteXlsxTipo;
}

function exigirFondoId(fondoIdCrudo: unknown): string {
  const fondoId = typeof fondoIdCrudo === "string" ? fondoIdCrudo.trim() : "";
  if (!fondoId || !/^[a-zA-Z0-9_-]{1,80}$/.test(fondoId)) {
    throw new ErrorReporte("VALIDACION", "Selecciona un fondo válido para consultar reportes.");
  }
  return fondoId;
}

function exigirRolBackoffice(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorReporte("NO_AUTENTICADO", "Debes iniciar sesión para continuar.");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    throw new ErrorReporte(
      "SEGUNDO_FACTOR_REQUERIDO",
      "Debes configurar el segundo factor de verificación antes de acceder a los reportes.",
    );
  }
  if (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE") {
    throw new ErrorReporte(
      "PERMISO_DENEGADO",
      "No tienes permiso para acceder al módulo de reportes y memoria anual.",
    );
  }
  return usuario;
}

function exigirPermisoVerFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  const actor = exigirRolBackoffice(usuario);
  if (!puede(actor, "fondo:ver", fondoId)) {
    throw new ErrorReporte("PERMISO_DENEGADO", "No tienes permiso para consultar este fondo.");
  }
  return actor;
}

function exigirPermisoAdministrarFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  const actor = exigirRolBackoffice(usuario);
  if (!puede(actor, "fondo:administrar", fondoId)) {
    throw new ErrorReporte(
      "PERMISO_DENEGADO",
      "No tienes permiso para publicar reportes en Documentos de este fondo.",
    );
  }
  return actor;
}

function obtenerFondosIdsPermitidos(usuario: UsuarioAcceso): string[] | undefined {
  if (usuario.rol === "ADMIN") {
    return undefined;
  }
  const ids = new Set<string>();
  for (const asignacion of usuario.asignaciones) {
    if (
      (asignacion.rol === "BACKOFFICE" || asignacion.rol === "ADMIN") &&
      puede(usuario, "fondo:ver", asignacion.fondoId)
    ) {
      ids.add(asignacion.fondoId);
    }
  }
  return Array.from(ids);
}

function construirClaveAlmacenamientoMemoria(fondoId: string, anio: number): string {
  const fondoSeguro = fondoId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `documentos/${fondoSeguro}/memoria-anual-${anio}/${randomUUID()}.docx`;
}

export function crearServicioReportes(deps: DependenciasReportes) {
  const { repositorio, almacenamiento } = deps;

  return {
    async listarFondosReportes(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<FondoResumenReporteDTO[]> {
      const actor = exigirRolBackoffice(usuario);
      if (!puede(actor, "fondo:ver")) {
        throw new ErrorReporte("PERMISO_DENEGADO", "No tienes permiso para listar fondos.");
      }
      const permitidos = obtenerFondosIdsPermitidos(actor);
      return repositorio.listarFondos(permitidos);
    },

    async obtenerVistaReportesFondo(
      usuario: UsuarioAcceso | null | undefined,
      fondoIdCrudo: string,
      anioCrudo?: unknown,
    ): Promise<VistaReportesFondoDTO> {
      const fondoId = exigirFondoId(fondoIdCrudo);
      const actor = exigirPermisoVerFondo(usuario, fondoId);
      const anio = validarAnioReporte(anioCrudo);

      const datos = await repositorio.obtenerDatosBaseFondoAnio(fondoId, anio);
      if (!datos) {
        throw new ErrorReporte("NO_ENCONTRADO", "No se encontró el fondo seleccionado.");
      }

      const borradorMemoria = construirBorradorMemoriaAnual(datos);
      const valoresCuota = construirFilasValorCuota(datos);
      const filasParticipes = construirFilasParticipes(datos, borradorMemoria.valorCuotaCierre);
      const filasPagos = construirFilasPagos(datos);
      const filasResultadoCount = datos.cierresMensuales.length + datos.flujosMensuales.length;

      const conteos: Record<ReporteXlsxTipo, number> = {
        participes: filasParticipes.length,
        valor_cuota: valoresCuota.length,
        pagos: filasPagos.length,
        resultado_operativo: filasResultadoCount,
      };

      const exportables: ResumenExportableDTO[] = CATALOGO_REPORTES_XLSX.map((item) => ({
        tipo: item.tipo,
        titulo: item.titulo,
        descripcion: item.descripcion,
        notaSeguridad: item.notaSeguridad,
        cantidadFilas: conteos[item.tipo],
        urlDescarga: `/backoffice/reportes/api/xlsx?fondoId=${encodeURIComponent(fondoId)}&anio=${anio}&tipo=${item.tipo}`,
      }));

      const memoriasPublicadas: MemoriaPublicadaDTO[] = datos.memoriasPublicadas.map((doc) => ({
        id: doc.id,
        codigoDocumento: doc.codigoDocumento,
        nombre: doc.nombre,
        nombreArchivo: doc.nombreArchivo,
        version: doc.version,
        esActual: doc.esActual,
        visibleParaInversionistas: doc.visibleParaInversionistas,
        tamanoBytes: doc.tamanoBytes ?? 0,
        hashSha256: doc.hashSha256 ?? "",
        subidoPorCorreo: doc.subidoPorCorreo ?? "",
        createdAtIso: doc.createdAt.toISOString(),
      }));

      return {
        fondo: {
          id: datos.fondo.id,
          codigo: datos.fondo.codigo,
          nombre: datos.fondo.nombre,
          moneda: datos.fondo.moneda,
        },
        anio,
        aniosDisponibles: datos.aniosDisponibles,
        borradorMemoria,
        exportables,
        valoresCuota,
        memoriasPublicadas,
        formatosSmvPendientes: FORMATOS_SMV_PENDIENTES,
        puedePublicar: puede(actor, "fondo:administrar", fondoId),
      };
    },

    async generarDescargaMemoriaDocx(
      usuario: UsuarioAcceso | null | undefined,
      fondoIdCrudo: string,
      anioCrudo: unknown,
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaReporte> {
      const fondoId = exigirFondoId(fondoIdCrudo);
      const actor = exigirPermisoVerFondo(usuario, fondoId);
      const anio = validarAnioReporte(anioCrudo);

      const datos = await repositorio.obtenerDatosBaseFondoAnio(fondoId, anio);
      if (!datos) {
        throw new ErrorReporte("NO_ENCONTRADO", "No se encontró el fondo seleccionado.");
      }

      const borrador = construirBorradorMemoriaAnual(datos);
      const { bytes, nombreArchivo } = generarDocxMemoriaAnual(borrador);
      const hashSha256 = calcularSha256(bytes);

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "REPORTE_MEMORIA_DOCX_DESCARGADO",
        entityType: "reporte",
        entityId: `${fondoId}:${anio}`,
        metadata: {
          fondoId,
          anio,
          nombreArchivo,
          tamanoBytes: bytes.byteLength,
          hashSha256,
          seccionesCompletas: borrador.seccionesCompletas,
          seccionesTotal: borrador.seccionesTotal,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo,
        mimeType: MIME_DOCX,
        hashSha256,
      };
    },

    async publicarMemoriaEnDocumentos(
      usuario: UsuarioAcceso | null | undefined,
      fondoIdCrudo: string,
      anioCrudo: unknown,
      ipAddress?: string | null,
    ): Promise<MemoriaPublicadaDTO> {
      const fondoId = exigirFondoId(fondoIdCrudo);
      const actor = exigirPermisoAdministrarFondo(usuario, fondoId);
      const anio = validarAnioReporte(anioCrudo);

      const datos = await repositorio.obtenerDatosBaseFondoAnio(fondoId, anio);
      if (!datos) {
        throw new ErrorReporte("NO_ENCONTRADO", "No se encontró el fondo seleccionado.");
      }

      const borrador = construirBorradorMemoriaAnual(datos);
      const { bytes, nombreArchivo } = generarDocxMemoriaAnual(borrador);
      const hashSha256 = calcularSha256(bytes);
      const ruta = construirClaveAlmacenamientoMemoria(fondoId, anio);

      await almacenamiento.guardar(ruta, bytes, MIME_DOCX);

      const codigoDocumento = `MEMORIA-ANUAL-${anio}`;
      const nombre = `Memoria anual ${anio} · ${datos.fondo.nombre}`;

      const persistido = await repositorio.publicarDocumentoMemoriaTx({
        fondoId,
        anio,
        codigoDocumento,
        nombre,
        nombreArchivo,
        mimeType: MIME_DOCX,
        tamanoBytes: bytes.byteLength,
        ruta,
        hashSha256,
        subidoPorId: actor.id,
        subidoPorCorreo: actor.email ?? "",
        ipAddress: ipAddress ?? null,
      });

      return {
        id: persistido.id,
        codigoDocumento: persistido.codigoDocumento,
        nombre: persistido.nombre,
        nombreArchivo: persistido.nombreArchivo,
        version: persistido.version,
        esActual: persistido.esActual,
        visibleParaInversionistas: persistido.visibleParaInversionistas,
        tamanoBytes: persistido.tamanoBytes,
        hashSha256: persistido.hashSha256,
        subidoPorCorreo: persistido.subidoPorCorreo,
        createdAtIso: persistido.createdAt.toISOString(),
      };
    },

    async generarDescargaXlsx(
      usuario: UsuarioAcceso | null | undefined,
      fondoIdCrudo: string,
      anioCrudo: unknown,
      tipoCrudo: unknown,
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaReporte> {
      const fondoId = exigirFondoId(fondoIdCrudo);
      const actor = exigirPermisoVerFondo(usuario, fondoId);
      const anio = validarAnioReporte(anioCrudo);
      const tipo = validarTipoReporteXlsx(tipoCrudo);

      const datos = await repositorio.obtenerDatosBaseFondoAnio(fondoId, anio);
      if (!datos) {
        throw new ErrorReporte("NO_ENCONTRADO", "No se encontró el fondo seleccionado.");
      }

      const { bytes, nombreArchivo } = await generarXlsxReporte(tipo, datos);
      const hashSha256 = calcularSha256(bytes);

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "REPORTE_XLSX_DESCARGADO",
        entityType: "reporte",
        entityId: `${fondoId}:${anio}:${tipo}`,
        metadata: {
          fondoId,
          anio,
          tipo,
          nombreArchivo,
          tamanoBytes: bytes.byteLength,
          hashSha256,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo,
        mimeType: MIME_XLSX,
        hashSha256,
      };
    },
  };
}

export type ServicioReportes = ReturnType<typeof crearServicioReportes>;
