import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type {
  EstadoAltaCatalogo,
  EstadoCuotaCatalogo,
  EstadoFondoCatalogo,
  EstadoGarantiaCatalogo,
  EstadoOperacionCatalogo,
  MonedaCatalogo,
  PreguntaFrecuenteItem,
  ResultadoComposicionFondo,
  TipoDocumentoCatalogo,
  TipoGarantiaCatalogo,
  TipoOperacionCatalogo,
  TipoRentaCatalogo,
} from "../../lib/catalogo";

export class ErrorCatalogo extends Error {
  readonly statusHttp: number;
  readonly codigo: string;

  constructor(message: string, statusHttp: number, codigo: string) {
    super(message);
    this.name = "ErrorCatalogo";
    this.statusHttp = statusHttp;
    this.codigo = codigo;
  }
}

export class ErrorAutenticacionCatalogo extends ErrorCatalogo {
  constructor(message = "Inicia sesión para continuar.") {
    super(message, 401, "NO_AUTENTICADO");
    this.name = "ErrorAutenticacionCatalogo";
  }
}

export class ErrorPermisoCatalogo extends ErrorCatalogo {
  constructor(message = "No tienes permiso para realizar esta acción.") {
    super(message, 403, "SIN_PERMISO");
    this.name = "ErrorPermisoCatalogo";
  }
}

export class ErrorAltaRequeridaCatalogo extends ErrorCatalogo {
  constructor(
    message = "Completa y aprueba tu alta de inversionista para acceder a este documento.",
  ) {
    super(message, 403, "ALTA_REQUERIDA");
    this.name = "ErrorAltaRequeridaCatalogo";
  }
}

export class ErrorCatalogoNoEncontrado extends ErrorCatalogo {
  constructor(message = "No se encontró la información solicitada.") {
    super(message, 404, "NO_ENCONTRADO");
    this.name = "ErrorCatalogoNoEncontrado";
  }
}

export class ErrorValidacionCatalogo extends ErrorCatalogo {
  constructor(message: string, statusHttp = 400) {
    super(message, statusHttp, "VALIDACION");
    this.name = "ErrorValidacionCatalogo";
  }
}

export class ErrorIntegridadCatalogo extends ErrorCatalogo {
  constructor(message = "No se pudo verificar la integridad del documento.") {
    super(message, 500, "INTEGRIDAD_INVALIDA");
    this.name = "ErrorIntegridadCatalogo";
  }
}

export interface FondoCatalogoResumenDTO {
  codigo: string;
  nombre: string;
  moneda: MonedaCatalogo;
  tipoRenta: TipoRentaCatalogo;
  estado: EstadoFondoCatalogo;
  rentabilidadObjetivoPct: string;
  plazoMeses: number;
  montoMinimo: string;
  resumenCorto: string | null;
  frecuenciaPagos: string | null;
}

export interface CatalogoInversionistaDTO {
  altaAprobada: boolean;
  estadoAlta: EstadoAltaCatalogo | null;
  fondos: FondoCatalogoResumenDTO[];
}

export interface GarantiaCatalogoDTO {
  id: string;
  tipo: TipoGarantiaCatalogo;
  titulo: string;
  detalle: string;
  moneda: MonedaCatalogo | null;
  valorDeclarado: string | null;
  tasacionVigente: string | null;
  fechaTasacionIso: string | null;
  estado: EstadoGarantiaCatalogo;
}

export interface CuotaOperacionCatalogoDTO {
  numero: number;
  fechaVencimientoIso: string;
  capital: string;
  interes: string;
  total: string;
  moneda: MonedaCatalogo;
  estado: EstadoCuotaCatalogo;
}

export interface OperacionCatalogoDTO {
  id: string;
  nombre: string;
  tipo: TipoOperacionCatalogo;
  estado: EstadoOperacionCatalogo;
  moneda: MonedaCatalogo;
  monto: string;
  saldoCapital: string;
  plazoMeses: number | null;
  tasaAnual: string | null;
  tirProyecto: string | null;
  ltvPct: string | null;
  tasacionTotal: string | null;
  garantiaResumen: string | null;
  originadorRazonSocial: string | null;
  garantias: GarantiaCatalogoDTO[];
  cronograma: CuotaOperacionCatalogoDTO[];
}

export interface CuotaCronogramaConsolidadoDTO {
  operacionId: string;
  operacionNombre: string;
  numero: number;
  fechaVencimientoIso: string;
  capital: string;
  interes: string;
  total: string;
  moneda: MonedaCatalogo;
  estado: EstadoCuotaCatalogo;
}

export interface DocumentoCatalogoDTO {
  id: string;
  codigoDocumento: string;
  tipo: TipoDocumentoCatalogo;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  createdAtIso: string;
}

export interface KpisFichaFondoDTO {
  rentabilidadObjetivoPct: string;
  tirObjetivoPromedioPct: string | null;
  ltvPromedioPonderadoPct: string | null;
  totalOperacionesMonto: string;
  cantidadOperaciones: number;
}

export interface FichaInversionistaAltaPendienteDTO {
  estado: "ALTA_PENDIENTE";
  altaAprobada: false;
  estadoAlta: EstadoAltaCatalogo | null;
  fondo: FondoCatalogoResumenDTO;
}

export interface FichaInversionistaCompletaDTO {
  estado: "COMPLETA";
  altaAprobada: true;
  estadoAlta: "APROBADO";
  fondo: FondoCatalogoResumenDTO;
  ficha: {
    tesis: string;
    estructura: string;
    preguntasFrecuentes: PreguntaFrecuenteItem[];
    trackRecordResumen: string | null;
    publicadoEnIso: string | null;
  };
  kpis: KpisFichaFondoDTO;
  composicion: ResultadoComposicionFondo;
  operaciones: OperacionCatalogoDTO[];
  cronogramaPagos: CuotaCronogramaConsolidadoDTO[];
  documentos: DocumentoCatalogoDTO[];
}

export type FichaInversionistaResultadoDTO =
  FichaInversionistaAltaPendienteDTO | FichaInversionistaCompletaDTO;

export interface FichaPublicaBackofficeDTO {
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  fondoMoneda: MonedaCatalogo;
  fondoPlazoMeses: number;
  fondoTasaObjetivo: string;
  existe: boolean;
  publicado: boolean;
  resumenCorto: string;
  tesis: string;
  estructura: string;
  preguntasFrecuentes: PreguntaFrecuenteItem[];
  montoMinimo: string;
  moneda: MonedaCatalogo;
  rentabilidadObjetivoPct: string;
  plazoMeses: number;
  trackRecordResumen: string;
  frecuenciaPagos: string;
  publicadoEnIso: string | null;
  actualizadoPorCorreo: string | null;
  updatedAtIso: string | null;
}

export interface FondoPublicadoInterno {
  fondoId: string;
  codigo: string;
  nombre: string;
  monedaFondo: MonedaCatalogo;
  tipoRenta: TipoRentaCatalogo;
  estado: EstadoFondoCatalogo;
  ficha: {
    id: string;
    publicado: boolean;
    resumenCorto: string | null;
    tesis: string;
    estructura: string;
    preguntasFrecuentesJson: unknown;
    montoMinimo: string;
    moneda: MonedaCatalogo;
    rentabilidadObjetivoPct: string;
    plazoMeses: number;
    trackRecordResumen: string | null;
    frecuenciaPagos: string | null;
    publicadoEn: Date | null;
    actualizadoPorCorreo: string | null;
    updatedAt: Date;
  };
}

export interface OperacionDetalleInterno {
  id: string;
  nombre: string;
  tipo: TipoOperacionCatalogo;
  estado: EstadoOperacionCatalogo;
  moneda: MonedaCatalogo;
  monto: string;
  plazoMeses: number | null;
  tasaAnual: string | null;
  tirProyecto: string | null;
  ltv: string | null;
  garantiaResumen: string | null;
  originadorRazonSocial: string | null;
  garantias: {
    id: string;
    tipo: TipoGarantiaCatalogo;
    titulo: string;
    detalle: string;
    moneda: MonedaCatalogo | null;
    valorDeclarado: string | null;
    tasacionVigente: string | null;
    fechaTasacion: Date | null;
    estado: EstadoGarantiaCatalogo;
    computaEnLtv: boolean;
  }[];
  cuotasProyecto: {
    numero: number;
    fechaVencimiento: Date;
    capital: string;
    interes: string;
    moneda: MonedaCatalogo;
    estado: EstadoCuotaCatalogo;
    pagadoEn: Date | null;
  }[];
}

export interface DetalleOperativoFondoInterno {
  ltvAlertaPct: string | null;
  ltvTopePct: string | null;
  operaciones: OperacionDetalleInterno[];
  documentos: DocumentoCatalogoDTO[];
}

export interface DocumentoCatalogoArchivoInterno {
  id: string;
  fondoId: string;
  fondoCodigo: string;
  codigoDocumento: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  ruta: string;
  hashSha256: string;
  esActual: boolean;
  visibleParaInversionistas: boolean;
  fichaPublicada: boolean;
}

export interface FondoParaEdicionInterno {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCatalogo;
  plazoMeses: number;
  tasaObjetivo: string;
  fichaPublica: {
    id: string;
    publicado: boolean;
    resumenCorto: string | null;
    tesis: string;
    estructura: string;
    preguntasFrecuentesJson: unknown;
    montoMinimo: string;
    moneda: MonedaCatalogo;
    rentabilidadObjetivoPct: string;
    plazoMeses: number;
    trackRecordResumen: string | null;
    frecuenciaPagos: string | null;
    publicadoEn: Date | null;
    actualizadoPorCorreo: string | null;
    updatedAt: Date;
  } | null;
}

export interface GuardarFichaPersistidaInput {
  fondoId: string;
  publicado: boolean;
  resumenCorto: string | null;
  tesis: string;
  estructura: string;
  preguntasFrecuentes: PreguntaFrecuenteItem[];
  montoMinimo: string;
  moneda: MonedaCatalogo;
  rentabilidadObjetivoPct: string;
  plazoMeses: number;
  trackRecordResumen: string | null;
  frecuenciaPagos: string | null;
  publicadoEn: Date | null;
  actualizadoPorId: string;
  actualizadoPorCorreo: string;
}

export interface RegistroAuditoriaCatalogo {
  actorId: string;
  actorEmail: string | null;
  action:
    | "FICHA_PUBLICA_CREADA"
    | "FICHA_PUBLICA_ACTUALIZADA"
    | "FICHA_PUBLICA_PUBLICADA"
    | "FICHA_PUBLICA_OCULTADA"
    | "CATALOGO_DOCUMENTO_DESCARGADO";
  entityType: "ficha_publica_fondo" | "documento";
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface ResultadoDescargaDocumentoCatalogo {
  bytes: Buffer;
  nombreArchivo: string;
  mimeType: string;
  hashSha256: string;
}

export interface RepositorioCatalogo {
  listarFondosPublicados(): Promise<FondoPublicadoInterno[]>;
  obtenerFondoPublicadoPorCodigo(codigo: string): Promise<FondoPublicadoInterno | null>;
  obtenerEstadoAltaUsuario(usuarioId: string): Promise<EstadoAltaCatalogo | null>;
  obtenerDetalleOperativoFondo(fondoId: string): Promise<DetalleOperativoFondoInterno>;
  obtenerDocumentoParaCatalogo(
    documentoId: string,
  ): Promise<DocumentoCatalogoArchivoInterno | null>;
  obtenerFondoParaEdicion(fondoId: string): Promise<FondoParaEdicionInterno | null>;
  guardarFichaPublicaConAuditoria(
    data: GuardarFichaPersistidaInput,
    auditoria: Omit<RegistroAuditoriaCatalogo, "entityId">,
  ): Promise<FondoParaEdicionInterno>;
  registrarAuditoria(auditoria: RegistroAuditoriaCatalogo): Promise<void>;
}

export interface DependenciasCatalogo {
  repositorio: RepositorioCatalogo;
  almacenamiento: AlmacenamientoArchivos;
}
