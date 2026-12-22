import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type {
  AlertaEvaluada,
  EstadoAlertaSupervisionCodigo,
  EstadoCuotaProyectoCodigo,
  EstadoGarantiaProyectoCodigo,
  EstadoLtvCodigo,
  EstadoRevisionReporteOriginadorCodigo,
  FuenteCajaFondo,
  MonedaSupervision,
  SeveridadAlertaCodigo,
  TipoAlertaSupervisionCodigo,
  TipoGarantiaProyectoCodigo,
} from "../../lib/supervision";

export interface RegistroAuditoriaSupervision {
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface ConfiguracionSupervisionRegistro {
  fondoId: string;
  ltvAlertaPct: string;
  ltvTopePct: string;
  actualizadoPorCorreo: string | null;
  updatedAt: Date;
}

export interface FondoSupervisionRegistro {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaSupervision;
  tipoRenta: string;
  estado: string;
  tasaObjetivo: string;
  configuracionSupervision: ConfiguracionSupervisionRegistro | null;
}

export interface CuotaProyectoRegistro {
  id: string;
  operacionId: string;
  numero: number;
  fechaVencimiento: Date;
  capital: string;
  interes: string;
  moneda: MonedaSupervision;
  montoPagado: string | null;
  pagadoEn: Date | null;
  referenciaPago: string | null;
  estado: EstadoCuotaProyectoCodigo;
  registradoPorCorreo: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GarantiaRegistro {
  id: string;
  operacionId: string;
  tipo: TipoGarantiaProyectoCodigo;
  titulo: string;
  detalle: string;
  moneda: MonedaSupervision | null;
  valorDeclarado: string | null;
  tasacionVigente: string | null;
  fechaTasacion: Date | null;
  venceTasacionEn: Date | null;
  vencePolizaORenuevaEn: Date | null;
  estado: EstadoGarantiaProyectoCodigo;
  computaEnLtv: boolean;
  actualizadoPorCorreo: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentoSupervisionRegistro {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  ruta: string;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  subidoPorCorreo: string;
  createdAt: Date;
}

export interface ReporteOriginadorRegistro {
  id: string;
  operacionId: string;
  periodo: string;
  nombre: string;
  subidoPorNombre: string | null;
  subidoPorId: string | null;
  documentoId: string | null;
  estadoRevision: EstadoRevisionReporteOriginadorCodigo;
  observacionRevision: string | null;
  revisadoPorId: string | null;
  revisadoPorCorreo: string | null;
  revisadoEn: Date | null;
  createdAt: Date;
  updatedAt: Date;
  documento: DocumentoSupervisionRegistro | null;
}

export interface ComentarioSupervisionRegistro {
  id: string;
  operacionId: string;
  mes: string;
  texto: string;
  avanceObraPct: string | null;
  unidadesVendidasPct: string | null;
  cobranzaVentasPct: string | null;
  esHechoRelevantePublicable: boolean;
  tituloHechoRelevante: string | null;
  autorId: string;
  autorNombre: string;
  autorCorreo: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AlertaSupervisionRegistro {
  id: string;
  fondoId: string;
  operacionId: string;
  tipo: TipoAlertaSupervisionCodigo;
  claveUnica: string;
  mensaje: string;
  severidad: string;
  estado: EstadoAlertaSupervisionCodigo;
  detectadaEn: Date;
  resueltaEn: Date | null;
  updatedAt: Date;
}

export interface OperacionSupervisionRegistro {
  id: string;
  fondoId: string;
  fondoNombre: string;
  fondoCodigo: string;
  fondoMoneda: MonedaSupervision;
  nombre: string;
  tipo: string;
  monto: string;
  moneda: MonedaSupervision;
  estado: string;
  etapa: string;
  originadorNombre: string | null;
  responsableNombre: string | null;
  desembolsoFecha: Date | null;
  desembolsoMonto: string | null;
  createdAt: Date;
  cuotasProyecto: CuotaProyectoRegistro[];
  garantias: GarantiaRegistro[];
  reportesOriginador: ReporteOriginadorRegistro[];
  comentariosSupervision: ComentarioSupervisionRegistro[];
  alertasSupervision: AlertaSupervisionRegistro[];
}

export interface DatosCajaFondoRegistro {
  compromisosTotal: string;
  cantidadParticipes: number;
  movimientosBancarios: Array<{ monto: string; moneda: MonedaSupervision }>;
  aportes: Array<{ monto: string; moneda: MonedaSupervision }>;
  desembolsos: Array<{ monto: string; moneda: MonedaSupervision }>;
  abonosPagados: Array<{ monto: string; moneda: MonedaSupervision }>;
  abonosProgramados: Array<{
    fechaProgramada: Date;
    monto: string;
    moneda: MonedaSupervision;
  }>;
  flujosMensuales: Array<{ mes: string; flujoReal: string; moneda: MonedaSupervision }>;
}

export interface BitacoraSupervisionRegistro {
  id: string;
  action: string;
  actorEmail: string | null;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

// === DTOs serializables para interfaz cliente ===

export interface ConfiguracionLtvDTO {
  fondoId: string;
  ltvAlertaPct: string;
  ltvTopePct: string;
  actualizadoPorCorreo: string | null;
  updatedAt: string | null;
}

export interface ResumenFinancieroFondoDTO {
  moneda: MonedaSupervision;
  colocado: string;
  compromisosTotal: string;
  porcentajeSobreCompromisos: string | null;
  caja: string;
  cajaFuente: FuenteCajaFondo;
  rentabilidadObjetivoPct: string;
  proximoPagoParticipes: {
    fecha: string;
    montoTotal: string;
    moneda: MonedaSupervision;
    cantidadAbonos: number;
  } | null;
  cantidadParticipes: number;
}

export interface FondoResumenSupervisionDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaSupervision;
  tipoRenta: string;
  estado: string;
  tasaObjetivo: string;
  proyectosSupervisados: number;
  alertasActivas: number;
  configuracionLtv: ConfiguracionLtvDTO;
}

export interface AlertaSupervisionDTO {
  id: string | null;
  fondoId: string;
  fondoNombre: string;
  operacionId: string;
  operacionNombre: string;
  tipo: TipoAlertaSupervisionCodigo;
  claveUnica: string;
  mensaje: string;
  severidad: SeveridadAlertaCodigo;
  estado: EstadoAlertaSupervisionCodigo;
  detectadaEn: string;
  resueltaEn: string | null;
  persistida: boolean;
}

export interface ProyectoResumenSupervisionDTO {
  id: string;
  fondoId: string;
  nombre: string;
  tipo: string;
  estado: string;
  etapa: string;
  moneda: MonedaSupervision;
  originadorNombre: string | null;
  responsableNombre: string | null;
  montoDesembolsado: string;
  saldoCapital: string;
  tasacionVigente: string;
  ltvPct: string | null;
  ltvEstado: EstadoLtvCodigo;
  cuotasTotal: number;
  cuotasPagadas: number;
  cuotasAtrasadas: number;
  maxDiasAtraso: number;
  avanceObraPct: string | null;
  unidadesVendidasPct: string | null;
  cobranzaVentasPct: string | null;
  alertasActivas: number;
  alertaPrincipal: string | null;
}

export interface CuotaProyectoDTO {
  id: string;
  operacionId: string;
  numero: number;
  fechaVencimiento: string;
  capital: string;
  interes: string;
  total: string;
  moneda: MonedaSupervision;
  montoPagado: string | null;
  pagadoEn: string | null;
  referenciaPago: string | null;
  estadoGuardado: EstadoCuotaProyectoCodigo;
  estadoEfectivo: EstadoCuotaProyectoCodigo;
  diasAtraso: number;
  registradoPorCorreo: string | null;
}

export interface GarantiaDTO {
  id: string;
  operacionId: string;
  tipo: TipoGarantiaProyectoCodigo;
  titulo: string;
  detalle: string;
  moneda: MonedaSupervision | null;
  valorDeclarado: string | null;
  tasacionVigente: string | null;
  fechaTasacion: string | null;
  venceTasacionEn: string | null;
  vencePolizaORenuevaEn: string | null;
  estado: EstadoGarantiaProyectoCodigo;
  computaEnLtv: boolean;
  actualizadoPorCorreo: string | null;
  diasParaVencerTasacion: number | null;
  diasParaVencerPoliza: number | null;
}

export interface ReporteOriginadorDTO {
  id: string;
  operacionId: string;
  periodo: string;
  nombre: string;
  subidoPorNombre: string | null;
  documentoId: string | null;
  documentoNombreArchivo: string | null;
  documentoTamanoBytes: number | null;
  documentoVisibleInversionistas: boolean;
  estadoRevision: EstadoRevisionReporteOriginadorCodigo;
  observacionRevision: string | null;
  revisadoPorCorreo: string | null;
  revisadoEn: string | null;
  createdAt: string;
}

export interface ComentarioSupervisionDTO {
  id: string;
  operacionId: string;
  mes: string;
  texto: string;
  avanceObraPct: string | null;
  unidadesVendidasPct: string | null;
  cobranzaVentasPct: string | null;
  esHechoRelevantePublicable: boolean;
  tituloHechoRelevante: string | null;
  autorNombre: string;
  autorCorreo: string;
  createdAt: string;
}

export interface BitacoraSupervisionItemDTO {
  id: string;
  action: string;
  actorEmail: string | null;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface VistaProyectoSupervisionDTO {
  proyecto: ProyectoResumenSupervisionDTO;
  fondoNombre: string;
  fondoCodigo: string;
  desembolsoFecha: string | null;
  configuracionLtv: ConfiguracionLtvDTO;
  tasacionFechaReciente: string | null;
  tasacionUsoMarcador: boolean;
  cuotas: CuotaProyectoDTO[];
  garantias: GarantiaDTO[];
  reportes: ReporteOriginadorDTO[];
  comentarios: ComentarioSupervisionDTO[];
  alertas: AlertaSupervisionDTO[];
  bitacora: BitacoraSupervisionItemDTO[];
  puedeOperar: boolean;
  puedeEditarUmbrales: boolean;
}

export interface PanelSupervisionDTO {
  vista: "resumen" | "proyecto" | "alertas";
  usuario: {
    id: string;
    nombre: string;
    email: string;
    rol: string;
  };
  fondos: FondoResumenSupervisionDTO[];
  fondoActivoId: string | null;
  fondoActivo: FondoResumenSupervisionDTO | null;
  resumenFondo: ResumenFinancieroFondoDTO | null;
  proyectosFondo: ProyectoResumenSupervisionDTO[];
  proyectoActivo: VistaProyectoSupervisionDTO | null;
  alertasGlobales: AlertaSupervisionDTO[];
  totalAlertasActivas: number;
  puedeOperarFondoActivo: boolean;
  puedeEditarUmbralesFondoActivo: boolean;
}

// === Entradas del servicio ===

export interface EntradaActualizarUmbralesLtv {
  ltvAlertaPct: unknown;
  ltvTopePct: unknown;
  ipAddress?: string | null;
}

export interface EntradaCrearCuota {
  numero: unknown;
  fechaVencimiento: unknown;
  capital: unknown;
  interes: unknown;
  moneda?: unknown;
  ipAddress?: string | null;
}

export interface EntradaRegistrarPagoCuota {
  pagadoEn: unknown;
  montoPagado: unknown;
  referenciaPago?: unknown;
  ipAddress?: string | null;
}

export interface EntradaGarantia {
  tipo: unknown;
  titulo: unknown;
  detalle: unknown;
  moneda?: unknown;
  valorDeclarado?: unknown;
  tasacionVigente?: unknown;
  fechaTasacion?: unknown;
  venceTasacionEn?: unknown;
  vencePolizaORenuevaEn?: unknown;
  estado?: unknown;
  computaEnLtv?: unknown;
  ipAddress?: string | null;
}

export interface EntradaSubirReporteOriginador {
  periodo: unknown;
  nombre: unknown;
  subidoPorNombre?: unknown;
  estadoRevision?: unknown;
  archivo?: {
    nombreArchivo: string;
    mimeType: string;
    contenido: Buffer | Uint8Array;
  } | null;
  ipAddress?: string | null;
}

export interface EntradaRevisarReporte {
  estadoRevision: unknown;
  observacionRevision?: unknown;
  ipAddress?: string | null;
}

export interface EntradaCrearComentario {
  mes: unknown;
  texto: unknown;
  avanceObraPct?: unknown;
  unidadesVendidasPct?: unknown;
  cobranzaVentasPct?: unknown;
  esHechoRelevantePublicable?: unknown;
  tituloHechoRelevante?: unknown;
  ipAddress?: string | null;
}

export interface EntradaMarcarAlertaAtendida {
  alertaId?: string | null;
  operacionId?: string | null;
  claveUnica?: string | null;
  ipAddress?: string | null;
}

export interface ResultadoDescargaReporte {
  bytes: Buffer;
  nombreArchivo: string;
  mimeType: string;
  hashSha256: string;
}

// === Contrato del repositorio ===

export interface RepositorioSupervision {
  listarFondos(fondosPermitidosIds?: readonly string[]): Promise<FondoSupervisionRegistro[]>;
  obtenerFondoPorId(fondoId: string): Promise<FondoSupervisionRegistro | null>;
  obtenerDatosCajaFondo(fondoId: string): Promise<DatosCajaFondoRegistro>;
  listarOperacionesSupervisadas(
    fondoIds?: readonly string[],
  ): Promise<OperacionSupervisionRegistro[]>;
  obtenerOperacionPorId(operacionId: string): Promise<OperacionSupervisionRegistro | null>;
  obtenerCuotaPorId(cuotaId: string): Promise<(CuotaProyectoRegistro & { fondoId: string }) | null>;
  obtenerGarantiaPorId(
    garantiaId: string,
  ): Promise<(GarantiaRegistro & { fondoId: string }) | null>;
  obtenerReportePorId(
    reporteId: string,
  ): Promise<(ReporteOriginadorRegistro & { fondoId: string }) | null>;
  obtenerDocumentoPorId(documentoId: string): Promise<DocumentoSupervisionRegistro | null>;
  obtenerAlertaPorId(alertaId: string): Promise<AlertaSupervisionRegistro | null>;
  obtenerBitacoraProyecto(operacionId: string): Promise<BitacoraSupervisionRegistro[]>;

  guardarConfiguracionLtv(
    data: {
      fondoId: string;
      ltvAlertaPct: string;
      ltvTopePct: string;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<ConfiguracionSupervisionRegistro>;

  crearCuota(
    data: {
      operacionId: string;
      numero: number;
      fechaVencimiento: Date;
      capital: string;
      interes: string;
      moneda: MonedaSupervision;
      estado: EstadoCuotaProyectoCodigo;
      registradoPorId: string;
      registradoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<CuotaProyectoRegistro>;

  registrarPagoCuota(
    cuotaId: string,
    data: {
      pagadoEn: Date;
      montoPagado: string;
      referenciaPago: string | null;
      registradoPorId: string;
      registradoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<CuotaProyectoRegistro>;

  crearGarantia(
    data: {
      operacionId: string;
      tipo: TipoGarantiaProyectoCodigo;
      titulo: string;
      detalle: string;
      moneda: MonedaSupervision | null;
      valorDeclarado: string | null;
      tasacionVigente: string | null;
      fechaTasacion: Date | null;
      venceTasacionEn: Date | null;
      vencePolizaORenuevaEn: Date | null;
      estado: EstadoGarantiaProyectoCodigo;
      computaEnLtv: boolean;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<GarantiaRegistro>;

  actualizarGarantia(
    garantiaId: string,
    data: {
      tipo: TipoGarantiaProyectoCodigo;
      titulo: string;
      detalle: string;
      moneda: MonedaSupervision | null;
      valorDeclarado: string | null;
      tasacionVigente: string | null;
      fechaTasacion: Date | null;
      venceTasacionEn: Date | null;
      vencePolizaORenuevaEn: Date | null;
      estado: EstadoGarantiaProyectoCodigo;
      computaEnLtv: boolean;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<GarantiaRegistro>;

  crearReporteOriginador(
    data: {
      operacionId: string;
      periodo: string;
      nombre: string;
      subidoPorNombre: string | null;
      subidoPorId: string;
      estadoRevision: EstadoRevisionReporteOriginadorCodigo;
      documento: {
        fondoId: string;
        codigoDocumento: string;
        nombre: string;
        nombreArchivo: string;
        mimeType: string;
        tamanoBytes: number;
        ruta: string;
        hashSha256: string;
        subidoPorId: string;
        subidoPorCorreo: string;
      } | null;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<ReporteOriginadorRegistro>;

  revisarReporteOriginador(
    reporteId: string,
    data: {
      estadoRevision: EstadoRevisionReporteOriginadorCodigo;
      observacionRevision: string | null;
      revisadoPorId: string;
      revisadoPorCorreo: string;
      revisadoEn: Date;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<ReporteOriginadorRegistro>;

  crearComentarioSupervision(
    data: {
      operacionId: string;
      mes: string;
      texto: string;
      avanceObraPct: string | null;
      unidadesVendidasPct: string | null;
      cobranzaVentasPct: string | null;
      esHechoRelevantePublicable: boolean;
      tituloHechoRelevante: string | null;
      autorId: string;
      autorNombre: string;
      autorCorreo: string;
    },
    auditorias: RegistroAuditoriaSupervision[],
  ): Promise<ComentarioSupervisionRegistro>;

  aplicarSincronizacionAlertas(
    fondoId: string,
    operacionId: string,
    plan: {
      crear: AlertaEvaluada[];
      actualizar: Array<{ id: string; mensaje: string; severidad: SeveridadAlertaCodigo }>;
      resolverIds: string[];
    },
    ahora: Date,
    auditoria: RegistroAuditoriaSupervision | null,
  ): Promise<AlertaSupervisionRegistro[]>;

  marcarAlertaAtendida(
    data: {
      alertaId: string | null;
      fondoId: string;
      operacionId: string;
      claveUnica: string;
      tipo: TipoAlertaSupervisionCodigo;
      mensaje: string;
      severidad: SeveridadAlertaCodigo;
      resueltaEn: Date;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<AlertaSupervisionRegistro>;

  registrarAuditoria(auditoria: RegistroAuditoriaSupervision): Promise<void>;
}

export interface DependenciasSupervision {
  repositorio: RepositorioSupervision;
  almacenamiento: AlmacenamientoArchivos;
  ahora?: () => Date;
}
