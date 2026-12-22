export type MonedaCodigo = "PEN" | "USD";
export type TipoRentaCodigo = "FIJA" | "VARIABLE";
export type EstadoFondoCodigo = "EN_CAPTACION" | "ACTIVO" | "EN_LIQUIDACION" | "LIQUIDADO";
export type TipoOperacionCodigo =
  "PRESTAMO" | "TITULIZACION_VARIABLE_CASCADA" | "TITULIZACION_VARIABLE_PURA" | "TITULIZACION_FIJA";
export type EstadoOperacionCodigo =
  "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA";
export type TipoPersonaCodigo = "NATURAL" | "JURIDICA";
export type TipoAbonoCodigo = "INTERES" | "CAPITAL" | "DIVIDENDO";
export type EstadoAbonoCodigo = "PROGRAMADO" | "PAGADO" | "ANULADO";
export type EstadoCierreMensualCodigo = "BORRADOR" | "APROBADO" | "AJUSTE";
export type EstadoSesionComiteCodigo = "PROGRAMADA" | "EN_CURSO" | "CERRADA";
export type ResultadoActaComiteCodigo = "APROBADO" | "APROBADO_CON_CONDICIONES" | "RECHAZADO";
export type EstadoCuotaProyectoCodigo = "PENDIENTE" | "PAGADA" | "ATRASADA";
export type EstadoGarantiaProyectoCodigo =
  "VIGENTE" | "INSCRITA_SUNARP" | "EN_CUSTODIA" | "POR_VENCER" | "VENCIDA" | "LIBERADA";

export const REPORTES_XLSX_TIPOS = [
  "participes",
  "valor_cuota",
  "pagos",
  "resultado_operativo",
] as const;

export type ReporteXlsxTipo = (typeof REPORTES_XLSX_TIPOS)[number];

export interface MetaReporteXlsx {
  tipo: ReporteXlsxTipo;
  titulo: string;
  descripcion: string;
  notaSeguridad: string;
  sufijoArchivo: string;
}

export const CATALOGO_REPORTES_XLSX: readonly MetaReporteXlsx[] = [
  {
    tipo: "participes",
    titulo: "Registro de partícipes",
    descripcion: "Suscripciones del fondo, aportes acumulados, cuotas vigentes y valor al cierre.",
    notaSeguridad: "Documento y cuenta de abono enmascarados.",
    sufijoArchivo: "registro-participes",
  },
  {
    tipo: "valor_cuota",
    titulo: "Valor cuota y cuotas",
    descripcion: "Serie histórica mensual de valor cuota, variación, cuotas vigentes y patrimonio.",
    notaSeguridad: "Cálculos exactos con moneda explícita.",
    sufijoArchivo: "valor-cuota",
  },
  {
    tipo: "pagos",
    titulo: "Pagos del año",
    descripcion: "Detalle de abonos programados, pagados y anulados con retención cuando aplica.",
    notaSeguridad: "Documento enmascarado; sin cuentas completas.",
    sufijoArchivo: "pagos",
  },
  {
    tipo: "resultado_operativo",
    titulo: "Resultado operativo",
    descripcion: "Cierres mensuales aprobados y comparativo de flujo real contra proyectado.",
    notaSeguridad: "Incluye versiones y desviaciones en moneda del fondo.",
    sufijoArchivo: "resultado-operativo",
  },
] as const;

export type EstadoSeccionMemoria = "COMPLETO" | "PENDIENTE";

export interface DefinicionSeccionMemoria {
  numero: number;
  clave: string;
  titulo: string;
  fuente: string;
}

/**
 * Las 8 secciones y fuentes exactas de "Memoria anual" definidas en
 * `docs/mockup/Backoffice.dc.html` (línea 432).
 */
export const SECCIONES_MEMORIA_CATALOGO: readonly DefinicionSeccionMemoria[] = [
  {
    numero: 1,
    clave: "datos_generales",
    titulo: "Datos generales y política de inversiones",
    fuente: "Reglamento vigente",
  },
  {
    numero: 2,
    clave: "comite_inversiones",
    titulo: "Comité de inversiones",
    fuente: "Miembros y sesiones del año",
  },
  {
    numero: 3,
    clave: "politica_distribucion",
    titulo: "Política de distribución",
    fuente: "Pagos a partícipes del año",
  },
  {
    numero: 4,
    clave: "resultado_operativo",
    titulo: "Resultado operativo",
    fuente: "Contabilidad del fondo",
  },
  {
    numero: 5,
    clave: "cartera_proyectos",
    titulo: "Cartera por proyecto: originador, saldo, vencimiento, valor y LTV",
    fuente: "Supervisión",
  },
  {
    numero: 6,
    clave: "hechos_relevantes",
    titulo: "Hechos relevantes del año",
    fuente: "Bitácoras de proyectos y comité",
  },
  {
    numero: 7,
    clave: "valor_cuota",
    titulo: "Valor cuota y número de cuotas",
    fuente: "Registro de partícipes",
  },
  {
    numero: 8,
    clave: "estados_financieros_auditados",
    titulo: "Estados financieros auditados",
    fuente: "Se adjunta al recibirlos del auditor",
  },
] as const;

export interface FormatoSmvPendiente {
  codigo: string;
  nombre: string;
  periodicidad: string;
  estado: "PENDIENTE_OPINION_LEGAL";
  nota: string;
}

/**
 * Estructura reservada para futuros formatos regulatorios de la SMV.
 * Permanecen deshabilitados hasta contar con la opinión legal correspondiente.
 */
export const FORMATOS_SMV_PENDIENTES: readonly FormatoSmvPendiente[] = [
  {
    codigo: "SMV-INF-TRIM",
    nombre: "Información financiera trimestral estructurada",
    periodicidad: "Trimestral",
    estado: "PENDIENTE_OPINION_LEGAL",
    nota: "Pendiente de validación legal sobre aplicabilidad y anexos vigentes.",
  },
  {
    codigo: "SMV-MEM-REG",
    nombre: "Anexo regulatorio de memoria anual",
    periodicidad: "Anual",
    estado: "PENDIENTE_OPINION_LEGAL",
    nota: "Se integrará a partir de las secciones del borrador cuando se defina el alcance legal.",
  },
  {
    codigo: "SMV-CAR-VAL",
    nombre: "Anexo de valorización y composición de cartera",
    periodicidad: "Mensual / Anual",
    estado: "PENDIENTE_OPINION_LEGAL",
    nota: "Estructura de columnas pendiente de confirmación normativa externa.",
  },
] as const;

export const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const ANIO_MINIMO_REPORTE = 2020;
export const ANIO_MAXIMO_REPORTE = 2035;

export interface CuentaBancariaResumenInput {
  banco: string;
  moneda: MonedaCodigo;
  numeroEnmascarado: string;
}

export interface DocumentoReferenciaInput {
  id: string;
  codigoDocumento: string;
  tipo: string;
  nombre: string;
  nombreArchivo: string;
  version: number;
  esActual: boolean;
  visibleParaInversionistas: boolean;
  tamanoBytes?: number;
  hashSha256?: string;
  subidoPorCorreo?: string;
  createdAt: Date;
}

export interface FondoReporteInput {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
  fechaInicio: Date;
  plazoMeses: number;
  tasaObjetivo: string;
  cuentasBancarias: CuentaBancariaResumenInput[];
}

export interface MiembroComiteInput {
  nombre: string;
  rolEtiqueta: string;
}

export interface SesionComiteInput {
  id: string;
  titulo: string;
  fechaProgramada: Date;
  estado: EstadoSesionComiteCodigo;
  quorumConfirmado: boolean;
  cantidadMiembrosPresentes: number;
  cantidadOperaciones: number;
}

export interface ActaComiteInput {
  id: string;
  codigoActa: string;
  sesionTitulo: string;
  operacionNombre: string;
  resultado: ResultadoActaComiteCodigo;
  condiciones: string | null;
  votosAprobar: number;
  votosCondiciones: number;
  votosRechazar: number;
  emitidaEn: Date;
}

export interface CuotaProyectoInput {
  fechaVencimiento: Date;
  capital: string;
  estado: EstadoCuotaProyectoCodigo;
}

export interface GarantiaProyectoInput {
  estado: EstadoGarantiaProyectoCodigo;
  tasacionVigente: string | null;
  computaEnLtv: boolean;
}

export interface OperacionReporteInput {
  id: string;
  nombre: string;
  tipo: TipoOperacionCodigo;
  estado: EstadoOperacionCodigo;
  moneda: MonedaCodigo;
  monto: string;
  ltv: string | null;
  plazoMeses: number | null;
  originadorNombre: string | null;
  originadorRuc: string | null;
  desembolsoFecha: Date | null;
  cuotasProyecto: CuotaProyectoInput[];
  garantias: GarantiaProyectoInput[];
}

export interface HechoRelevanteInput {
  id: string;
  mes: string;
  operacionNombre: string;
  titulo: string;
  texto: string;
  autorNombre: string;
  createdAt: Date;
}

export interface AporteReporteInput {
  fecha: Date;
  moneda: MonedaCodigo;
  monto: string;
  cuotasEmitidas: string;
}

export interface AbonoReporteInput {
  id: string;
  fechaProgramada: Date;
  fechaPagada: Date | null;
  tipo: TipoAbonoCodigo;
  moneda: MonedaCodigo;
  monto: string;
  estado: EstadoAbonoCodigo;
  retencionIr: string | null;
  netoAPagar: string | null;
}

export interface SuscripcionReporteInput {
  id: string;
  fecha: Date;
  moneda: MonedaCodigo;
  montoComprometido: string;
  cuotas: string;
  participeNombre: string;
  participeTipoPersona: TipoPersonaCodigo;
  participeDocumentoEnmascarado: string;
  participeBancoAbono: string | null;
  participeNumeroCuentaAbono: string | null;
  aportes: AporteReporteInput[];
  abonos: AbonoReporteInput[];
}

export interface ValorCuotaReporteInput {
  fecha: Date;
  moneda: MonedaCodigo;
  valor: string;
}

export interface CierreMensualReporteInput {
  mes: string;
  version: number;
  moneda: MonedaCodigo;
  patrimonioNeto: string;
  numeroCuotas: string;
  valorCuota: string;
  estado: EstadoCierreMensualCodigo;
  aprobadoPorCorreo: string | null;
  aprobadoEn: Date | null;
  observaciones: string | null;
}

export interface FlujoMensualReporteInput {
  mes: string;
  moneda: MonedaCodigo;
  flujoProyectado: string;
  flujoReal: string;
  comentario: string | null;
}

export interface DatosBaseFondoAnio {
  anio: number;
  fechaCorte: Date;
  fondo: FondoReporteInput;
  reglamentoActual: DocumentoReferenciaInput | null;
  estadosAuditadosDoc: DocumentoReferenciaInput | null;
  miembrosComite: MiembroComiteInput[];
  sesionesComite: SesionComiteInput[];
  actasComite: ActaComiteInput[];
  operaciones: OperacionReporteInput[];
  hechosRelevantes: HechoRelevanteInput[];
  suscripciones: SuscripcionReporteInput[];
  valoresCuotaHistorico: ValorCuotaReporteInput[];
  cierresMensuales: CierreMensualReporteInput[];
  flujosMensuales: FlujoMensualReporteInput[];
  memoriasPublicadas: DocumentoReferenciaInput[];
  aniosDisponibles: number[];
}

export interface TablaSeccionMemoria {
  columnas: string[];
  filas: string[][];
}

export interface SeccionMemoriaBorrador {
  numero: number;
  clave: string;
  titulo: string;
  fuente: string;
  estado: EstadoSeccionMemoria;
  resumen: string;
  parrafos: string[];
  tabla?: TablaSeccionMemoria;
}

export interface FilaValorCuotaReporte {
  fechaIso: string;
  fechaUi: string;
  mes: string;
  moneda: MonedaCodigo;
  valorCuota: string;
  variacionPct: string | null;
  numeroCuotas: string;
  patrimonioEstimado: string;
  estadoCierre: EstadoCierreMensualCodigo | null;
  origen: string;
}

export interface FilaParticipeReporte {
  fondoNombre: string;
  fondoCodigo: string;
  moneda: MonedaCodigo;
  participeNombre: string;
  tipoPersonaEtiqueta: string;
  documentoEnmascarado: string;
  bancoAbono: string;
  cuentaAbonoEnmascarada: string;
  fechaSuscripcionIso: string;
  montoComprometido: string;
  aportesAnio: string;
  aportesAcumulados: string;
  cuotas: string;
  valorCuotaCierre: string | null;
  valorEstimado: string | null;
}

export interface FilaPagoReporte {
  fondoNombre: string;
  fondoCodigo: string;
  moneda: MonedaCodigo;
  fechaProgramadaIso: string;
  fechaPagadaIso: string | null;
  participeNombre: string;
  documentoEnmascarado: string;
  tipoEtiqueta: string;
  estadoEtiqueta: string;
  estadoCodigo: EstadoAbonoCodigo;
  monto: string;
  retencionIr: string | null;
  netoAPagar: string | null;
}

export interface FilaCarteraProyecto {
  operacionNombre: string;
  tipoEtiqueta: string;
  estadoEtiqueta: string;
  originador: string;
  saldoCapital: string;
  moneda: MonedaCodigo;
  vencimiento: string;
  valorGarantia: string | null;
  ltvPct: string | null;
}

export interface BorradorMemoriaAnual {
  anio: number;
  fechaGeneracionIso: string;
  fechaCorteEtiqueta: string;
  fondo: {
    id: string;
    codigo: string;
    nombre: string;
    moneda: MonedaCodigo;
    tipoRentaEtiqueta: string;
    estadoEtiqueta: string;
    tasaObjetivoPct: string;
    plazoMeses: number;
    fechaInicioDocumento: string;
  };
  secciones: SeccionMemoriaBorrador[];
  seccionesCompletas: number;
  seccionesTotal: number;
  valorCuotaCierre: string | null;
  cuotasCierre: string;
  cantidadParticipesActivos: number;
  totalPagosPagadosAnio: string;
  totalPagosProgramadosAnio: string;
  totalFlujoRealAnio: string;
  totalFlujoProyectadoAnio: string;
  totalSaldoCartera: string;
  carteraProyectos: FilaCarteraProyecto[];
  notaRentabilidad: string;
  notaSmv: string;
}

export type CodigoErrorReporte =
  | "NO_AUTENTICADO"
  | "SEGUNDO_FACTOR_REQUERIDO"
  | "PERMISO_DENEGADO"
  | "VALIDACION"
  | "NO_ENCONTRADO";

const STATUS_POR_CODIGO: Record<CodigoErrorReporte, number> = {
  NO_AUTENTICADO: 401,
  SEGUNDO_FACTOR_REQUERIDO: 403,
  PERMISO_DENEGADO: 403,
  VALIDACION: 400,
  NO_ENCONTRADO: 404,
};

export class ErrorReporte extends Error {
  readonly codigo: CodigoErrorReporte;
  readonly statusHttp: number;

  constructor(codigo: CodigoErrorReporte, mensaje: string, statusHttp?: number) {
    super(mensaje);
    this.name = "ErrorReporte";
    this.codigo = codigo;
    this.statusHttp = statusHttp ?? STATUS_POR_CODIGO[codigo];
  }
}
