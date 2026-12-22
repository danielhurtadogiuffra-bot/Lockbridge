import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";

export type MonedaEmpresa = "PEN" | "USD";

export type TipoOperacionEmpresa =
  "PRESTAMO" | "TITULIZACION_VARIABLE_CASCADA" | "TITULIZACION_VARIABLE_PURA" | "TITULIZACION_FIJA";

export type EtapaOperacionEmpresa =
  "PROSPECTO" | "INFORMACION" | "EVALUACION" | "COMITE" | "FORMALIZACION" | "DESEMBOLSADO";

export type BloqueSolicitudEmpresa = "EMPRESA" | "PLAFT" | "PROYECTO";

export type EstadoItemSolicitudEmpresa = "PENDIENTE" | "ENTREGADO" | "OBSERVADO" | "APROBADO";

export type EstadoReporteEmpresa = "FALTANTE" | "POR_REVISAR" | "OBSERVADO" | "APROBADO";

export class ErrorEmpresa extends Error {
  readonly codigo: string;
  readonly statusHttp: number;

  constructor(mensaje: string, codigo: string, statusHttp = 400) {
    super(mensaje);
    this.name = "ErrorEmpresa";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}

export interface OriginadorVinculadoRegistro {
  id: string;
  razonSocial: string;
  ruc: string;
  contactoNombre: string;
  usuarioId: string;
}

export interface OriginadorPublicoDTO {
  razonSocial: string;
  ruc: string;
}

export interface DocumentoEmpresaDTO {
  id: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  createdAt: string;
}

export interface DocumentoEmpresaRegistro {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  ruta: string;
  hashSha256: string;
  createdAt: Date;
}

export interface ItemSolicitudEmpresaDTO {
  id: string;
  orden: number;
  bloque: BloqueSolicitudEmpresa;
  item: string;
  solicitadoEn: string;
  entregadoEn: string | null;
  estado: EstadoItemSolicitudEmpresa;
  observacion: string | null;
  documento: DocumentoEmpresaDTO | null;
}

export interface ReporteMensualEmpresaDTO {
  id: string;
  operacionId: string;
  periodo: string;
  nombre: string;
  estadoRevision: EstadoReporteEmpresa;
  observacionRevision: string | null;
  createdAt: string;
  documento: DocumentoEmpresaDTO | null;
}

export interface OperacionResumenEmpresaDTO {
  id: string;
  nombre: string;
  tipo: TipoOperacionEmpresa;
  etapa: EtapaOperacionEmpresa;
  monto: string;
  moneda: MonedaEmpresa;
  cargaHabilitada: boolean;
  itemsPendientes: number;
  itemsObservados: number;
  itemsEntregados: number;
  itemsAprobados: number;
  reportesTotal: number;
  updatedAt: string;
}

export interface OperacionDetalleEmpresaDTO {
  id: string;
  nombre: string;
  tipo: TipoOperacionEmpresa;
  etapa: EtapaOperacionEmpresa;
  monto: string;
  moneda: MonedaEmpresa;
  cargaHabilitada: boolean;
  updatedAt: string;
}

export interface PanelEmpresaDTO {
  vinculado: boolean;
  originador: OriginadorPublicoDTO | null;
  resumen: {
    totalOperaciones: number;
    itemsPendientes: number;
    itemsObservados: number;
    reportesMensuales: number;
  };
  operaciones: OperacionResumenEmpresaDTO[];
}

export interface DetalleOperacionEmpresaDTO {
  originador: OriginadorPublicoDTO;
  operacion: OperacionDetalleEmpresaDTO;
  itemsSolicitud: ItemSolicitudEmpresaDTO[];
  reportesMensuales: ReporteMensualEmpresaDTO[];
}

export interface ItemSolicitudEmpresaRegistro {
  id: string;
  operacionId: string;
  orden: number;
  bloque: BloqueSolicitudEmpresa;
  item: string;
  solicitadoEn: Date;
  entregadoEn: Date | null;
  estado: EstadoItemSolicitudEmpresa;
  observacion: string | null;
  documento: {
    id: string;
    nombreArchivo: string;
    mimeType: string;
    tamanoBytes: number;
    version: number;
    createdAt: Date;
  } | null;
}

export interface ReporteMensualEmpresaRegistro {
  id: string;
  operacionId: string;
  periodo: string;
  nombre: string;
  estadoRevision: EstadoReporteEmpresa;
  observacionRevision: string | null;
  createdAt: Date;
  documento: {
    id: string;
    nombreArchivo: string;
    mimeType: string;
    tamanoBytes: number;
    version: number;
    createdAt: Date;
  } | null;
}

export interface OperacionEmpresaListaRegistro {
  id: string;
  nombre: string;
  tipo: TipoOperacionEmpresa;
  etapa: EtapaOperacionEmpresa;
  monto: { toFixed: (digits?: number) => string };
  moneda: MonedaEmpresa;
  tieneDestinoCarga: boolean;
  itemsEstados: EstadoItemSolicitudEmpresa[];
  reportesTotal: number;
  updatedAt: Date;
}

export interface OperacionEmpresaDetalleRegistro {
  id: string;
  originadorId: string | null;
  fondoId: string | null;
  nombre: string;
  tipo: TipoOperacionEmpresa;
  etapa: EtapaOperacionEmpresa;
  monto: { toFixed: (digits?: number) => string };
  moneda: MonedaEmpresa;
  updatedAt: Date;
  itemsSolicitud: ItemSolicitudEmpresaRegistro[];
  reportesOriginador: ReporteMensualEmpresaRegistro[];
}

export interface ItemParaCargaRegistro {
  id: string;
  operacionId: string;
  orden: number;
  bloque: BloqueSolicitudEmpresa;
  item: string;
  estado: EstadoItemSolicitudEmpresa;
  documento: {
    id: string;
    fondoId: string;
    codigoDocumento: string;
    version: number;
  } | null;
  operacion: {
    id: string;
    originadorId: string | null;
    fondoId: string | null;
    nombre: string;
    etapa: EtapaOperacionEmpresa;
  };
}

export interface ArchivoSubidaEmpresaInput {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}

export interface EntradaSubirReporteEmpresa {
  periodo: string;
  nombre: string;
  archivo: ArchivoSubidaEmpresaInput;
}

export interface ResultadoDescargaEmpresa {
  bytes: Buffer;
  nombreArchivo: string;
  mimeType: string;
  hashSha256: string;
}

export interface RegistroAuditoriaEmpresa {
  actorId: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface DocumentoNuevoEmpresaInput {
  fondoId: string;
  codigoDocumento: string;
  tipo: "OTRO" | "REPORTE";
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  ruta: string;
  hashSha256: string;
  subidoPorId: string;
  subidoPorCorreo: string;
  reemplazaDocumentoId?: string | null;
  version?: number;
}

export interface RepositorioEmpresa {
  obtenerOriginadorPorUsuarioId(usuarioId: string): Promise<OriginadorVinculadoRegistro | null>;
  listarOperacionesPorOriginador(originadorId: string): Promise<OperacionEmpresaListaRegistro[]>;
  obtenerOperacionPorId(operacionId: string): Promise<OperacionEmpresaDetalleRegistro | null>;
  obtenerItemPorId(itemId: string): Promise<ItemParaCargaRegistro | null>;
  guardarDocumentoItemSolicitud(params: {
    itemId: string;
    operacionId: string;
    entregadoEn: Date;
    avanzarAInformacion: boolean;
    documento: DocumentoNuevoEmpresaInput;
    auditoria: RegistroAuditoriaEmpresa;
  }): Promise<ItemSolicitudEmpresaRegistro>;
  crearReporteMensual(params: {
    operacionId: string;
    periodo: string;
    nombre: string;
    subidoPorId: string;
    subidoPorNombre: string;
    documento: DocumentoNuevoEmpresaInput;
    auditoria: RegistroAuditoriaEmpresa;
  }): Promise<ReporteMensualEmpresaRegistro>;
  obtenerDocumentoPropio(
    documentoId: string,
    originadorId: string,
  ): Promise<DocumentoEmpresaRegistro | null>;
  registrarAuditoria(evento: RegistroAuditoriaEmpresa): Promise<void>;
}

export interface DependenciasEmpresa {
  repositorio: RepositorioEmpresa;
  almacenamiento: AlmacenamientoArchivos;
  ahora?: () => Date;
}
