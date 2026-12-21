import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";

export const TIPOS_DOCUMENTO = [
  "REGLAMENTO",
  "CONTRATO",
  "REPORTE",
  "SESION_SEGUIMIENTO",
  "OTRO",
] as const;

export type TipoDocumentoCodigo = (typeof TIPOS_DOCUMENTO)[number];

export const ETIQUETA_TIPO_DOCUMENTO: Record<TipoDocumentoCodigo, string> = {
  REGLAMENTO: "Reglamento",
  CONTRATO: "Contrato",
  REPORTE: "Reporte",
  SESION_SEGUIMIENTO: "Sesión de seguimiento",
  OTRO: "Otro",
};

export const DESCRIPCION_GRUPO_DOCUMENTO: Record<TipoDocumentoCodigo, string> = {
  REGLAMENTO: "Normas y condiciones vigentes del fondo",
  CONTRATO: "Contratos y anexos emitidos",
  REPORTE: "One Sheet mensual, estados y reportes periódicos",
  SESION_SEGUIMIENTO: "Presentaciones y material de sesiones de seguimiento",
  OTRO: "Otros documentos informativos",
};

export type AccionAuditoriaDocumento =
  | "DOCUMENTO_SUBIDO"
  | "DOCUMENTO_REEMPLAZADO"
  | "DOCUMENTO_VISIBILIDAD_ACTUALIZADA"
  | "DOCUMENTO_DESCARGADO"
  | "DOCUMENTO_INTEGRIDAD_INVALIDA";

export interface FondoBasicoDTO {
  id: string;
  codigo: string;
  nombre: string;
}

export interface DocumentoDTO {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  tipo: TipoDocumentoCodigo;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  esActual: boolean;
  ruta: string;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  subidoPorId: string;
  subidoPorCorreo: string;
  createdAt: Date;
  fondo?: FondoBasicoDTO;
}

export interface DocumentoPublicoDTO {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  tipo: TipoDocumentoCodigo;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  esActual: boolean;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  subidoPorCorreo: string;
  createdAt: Date;
  fondo?: FondoBasicoDTO;
}

export interface RegistroAuditoriaInput {
  actorId: string | null;
  actorEmail: string | null;
  action: AccionAuditoriaDocumento;
  entityType: "documento";
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface RegistroAuditoriaDTO {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  ipAddress: string | null;
  createdAt: Date;
}

export interface FiltrosAuditoria {
  actor?: string;
  action?: string;
  entityType?: string;
  desde?: string | Date;
  hasta?: string | Date;
  limit?: number;
}

export interface FiltrosAuditoriaNormalizados {
  actor?: string;
  action?: string;
  entityType?: string;
  desde?: Date;
  hasta?: Date;
  limit: number;
}

export interface ResultadoAuditoriaDTO {
  registros: RegistroAuditoriaDTO[];
  accionesDisponibles: string[];
  entidadesDisponibles: string[];
}

export interface ResultadoListaInversionistaDTO {
  fondos: FondoBasicoDTO[];
  documentos: DocumentoPublicoDTO[];
}

export interface EntradaSubirDocumento {
  fondoId: string;
  codigoDocumento?: string;
  tipo: TipoDocumentoCodigo;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer | Uint8Array;
  visibleParaInversionistas?: boolean;
  ipAddress?: string | null;
}

export interface EntradaReemplazarDocumento {
  nombre?: string;
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer | Uint8Array;
  visibleParaInversionistas?: boolean;
  ipAddress?: string | null;
}

export interface ResultadoDescargaDocumento {
  bytes: Buffer;
  nombreArchivo: string;
  mimeType: string;
  hashSha256: string;
}

export interface CrearDocumentoPersistidoInput {
  fondoId: string;
  codigoDocumento: string;
  tipo: TipoDocumentoCodigo;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  esActual: boolean;
  ruta: string;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  subidoPorId: string;
  subidoPorCorreo: string;
}

export interface ReemplazarDocumentoTxInput {
  fondoId: string;
  codigoDocumento: string;
  documentoAnteriorId: string;
  nuevoDocumento: Omit<CrearDocumentoPersistidoInput, "version" | "esActual">;
  auditoria: Omit<RegistroAuditoriaInput, "entityId" | "metadata"> & {
    metadataBase: Record<string, unknown>;
  };
}

export interface RepositorioDocumentos {
  fondoExiste(fondoId: string): Promise<boolean>;
  listarFondos(fondosIds?: readonly string[]): Promise<FondoBasicoDTO[]>;
  obtenerPorId(documentoId: string): Promise<DocumentoDTO | null>;
  existeCodigoEnFondo(fondoId: string, codigoDocumento: string): Promise<boolean>;
  crearConAuditoria(
    data: CrearDocumentoPersistidoInput,
    auditoria: Omit<RegistroAuditoriaInput, "entityId">,
  ): Promise<DocumentoDTO>;
  reemplazarEnTransaccion(input: ReemplazarDocumentoTxInput): Promise<DocumentoDTO>;
  actualizarVisibilidadConAuditoria(
    documentoId: string,
    visible: boolean,
    auditoria: RegistroAuditoriaInput,
  ): Promise<DocumentoDTO>;
  listarPorFondos(fondosIds?: readonly string[]): Promise<DocumentoDTO[]>;
  listarActualesVisibles(fondosIds: readonly string[]): Promise<DocumentoDTO[]>;
  obtenerFondosSuscritosIds(usuarioId: string): Promise<string[]>;
  registrarAuditoria(input: RegistroAuditoriaInput): Promise<void>;
  listarAuditoria(filtros: FiltrosAuditoriaNormalizados): Promise<ResultadoAuditoriaDTO>;
}

export interface DependenciasDocumentos {
  repositorio: RepositorioDocumentos;
  almacenamiento: AlmacenamientoArchivos;
}

export class ErrorDocumento extends Error {
  readonly statusHttp: number;
  readonly codigo: string;

  constructor(mensaje: string, statusHttp: number, codigo: string) {
    super(mensaje);
    this.name = "ErrorDocumento";
    this.statusHttp = statusHttp;
    this.codigo = codigo;
  }
}

export class ErrorPermisoDocumento extends ErrorDocumento {
  constructor(mensaje = "No tienes permiso para realizar esta acción.") {
    super(mensaje, 403, "PERMISO_DENEGADO");
    this.name = "ErrorPermisoDocumento";
  }
}

export class ErrorAutenticacionDocumento extends ErrorDocumento {
  constructor(mensaje = "Debes iniciar sesión para continuar.") {
    super(mensaje, 401, "NO_AUTENTICADO");
    this.name = "ErrorAutenticacionDocumento";
  }
}

export class ErrorValidacionDocumento extends ErrorDocumento {
  constructor(mensaje: string, statusHttp = 400) {
    super(mensaje, statusHttp, "VALIDACION_INVALIDA");
    this.name = "ErrorValidacionDocumento";
  }
}

export class ErrorDocumentoNoEncontrado extends ErrorDocumento {
  constructor(mensaje = "No se encontró el documento solicitado.") {
    super(mensaje, 404, "DOCUMENTO_NO_ENCONTRADO");
    this.name = "ErrorDocumentoNoEncontrado";
  }
}

export class ErrorIntegridadDocumento extends ErrorDocumento {
  constructor(
    mensaje = "No se pudo verificar la integridad del archivo almacenado. Se registró el incidente.",
  ) {
    super(mensaje, 409, "INTEGRIDAD_INVALIDA");
    this.name = "ErrorIntegridadDocumento";
  }
}
