import type { Prisma } from "@prisma/client";
import type { MonedaCodigo, TipoPersonaCodigo } from "../../lib/fondos/types";

export type CampoImportacion =
  | "codigoFondo"
  | "correoParticipe"
  | "nombreParticipe"
  | "tipoPersona"
  | "documentoEnmascarado"
  | "fecha"
  | "moneda"
  | "montoAporte"
  | "valorCuota"
  | "cuotasEmitidas";

export interface DefinicionColumnaMapeo {
  campo: CampoImportacion;
  etiqueta: string;
  requerido: boolean;
  descripcion: string;
  ejemplo: string;
  alias: readonly string[];
}

export interface FilaCrudaExcel {
  numeroFila: number;
  valores: Partial<Record<CampoImportacion, unknown>>;
}

export interface ResultadoLecturaExcel {
  nombreHoja: string;
  encabezadosDetectados: string[];
  columnasMapeadas: Partial<Record<CampoImportacion, string>>;
  columnasFaltantes: CampoImportacion[];
  filas: FilaCrudaExcel[];
}

export interface FondoReferencia {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
}

export type CodigoErrorFila =
  | "FONDO_INEXISTENTE"
  | "MONTO_NO_NUMERICO"
  | "MONEDA_FALTANTE"
  | "MONEDA_INCOMPATIBLE"
  | "PARTICIPE_DUPLICADO"
  | "FECHA_INVALIDA"
  | "VALOR_CUOTA_INVALIDO"
  | "CUOTAS_INCONSISTENTES"
  | "CAMPO_REQUERIDO"
  | "TIPO_PERSONA_INVALIDO";

export interface DetalleErrorFila {
  codigo: CodigoErrorFila;
  motivo: string;
}

export interface FilaImportacionValida {
  numeroFila: number;
  fondoId: string;
  codigoFondo: string;
  nombreFondo: string;
  correoParticipe: string;
  nombreParticipe: string;
  tipoPersona: TipoPersonaCodigo;
  documentoEnmascarado: string;
  fecha: Date;
  fechaIso: string;
  moneda: MonedaCodigo;
  montoAporte: Prisma.Decimal;
  valorCuota: Prisma.Decimal;
  cuotasEmitidas: Prisma.Decimal;
  cuotasCalculadas: boolean;
}

export interface ErrorFilaImportacion {
  numeroFila: number;
  codigoFondo: string | null;
  correoParticipe: string | null;
  codigo: CodigoErrorFila;
  motivo: string;
  errores: DetalleErrorFila[];
}

export interface TotalPorMoneda {
  moneda: MonedaCodigo;
  monto: Prisma.Decimal;
}

export interface ResumenValidacion {
  totalFilas: number;
  totalValidas: number;
  totalConError: number;
  participesUnicos: number;
  fondosInvolucrados: string[];
  montoTotalPorMoneda: TotalPorMoneda[];
  cuotasTotales: Prisma.Decimal;
  columnasFaltantes: CampoImportacion[];
}

export interface ResultadoValidacion {
  filasValidas: FilaImportacionValida[];
  filasConError: ErrorFilaImportacion[];
  resumen: ResumenValidacion;
}

export interface FilaValidaDTO {
  numeroFila: number;
  codigoFondo: string;
  nombreFondo: string;
  correoParticipe: string;
  nombreParticipe: string;
  tipoPersona: TipoPersonaCodigo;
  documentoEnmascarado: string;
  fechaIso: string;
  moneda: MonedaCodigo;
  montoAporte: string;
  valorCuota: string;
  cuotasEmitidas: string;
  cuotasCalculadas: boolean;
}

export interface VistaPreviaImportacionDTO {
  nombreArchivo: string;
  nombreHoja: string;
  encabezadosDetectados: string[];
  columnasMapeadas: Partial<Record<CampoImportacion, string>>;
  columnasFaltantes: CampoImportacion[];
  filasValidas: FilaValidaDTO[];
  filasConError: ErrorFilaImportacion[];
  resumen: {
    totalFilas: number;
    totalValidas: number;
    totalConError: number;
    participesUnicos: number;
    fondosInvolucrados: string[];
    montoTotalPorMoneda: { moneda: MonedaCodigo; monto: string }[];
    cuotasTotales: string;
  };
}

export interface ConteosImportacion {
  filasProcesadas: number;
  participesCreados: number;
  participesActualizados: number;
  valoresCuotaCreados: number;
  valoresCuotaActualizados: number;
  suscripcionesCreadas: number;
  suscripcionesActualizadas: number;
  aportesCreados: number;
  aportesOmitidos: number;
}

export interface ResultadoImportacionDTO {
  nombreArchivo: string;
  nombreHoja: string;
  conteos: ConteosImportacion;
  fondosProcesados: string[];
  accionAuditoria: "IMPORTACION_TRACKER_CUOTAS";
  fechaProceso: string;
}

export interface ParticipeRegistro {
  id: string;
  correo: string;
  nombre: string;
  tipoPersona: TipoPersonaCodigo;
  documentoEnmascarado: string;
}

export interface ValorCuotaRegistro {
  id: string;
  fondoId: string;
  fecha: Date;
  moneda: MonedaCodigo;
  valor: Prisma.Decimal;
}

export interface SuscripcionRegistro {
  id: string;
  participeId: string;
  fondoId: string;
  fecha: Date;
  moneda: MonedaCodigo;
  montoComprometido: Prisma.Decimal;
  cuotas: Prisma.Decimal;
}

export interface AporteRegistro {
  id: string;
  suscripcionId: string;
  fecha: Date;
  moneda: MonedaCodigo;
  monto: Prisma.Decimal;
  cuotasEmitidas: Prisma.Decimal;
  valorCuotaUsado: Prisma.Decimal;
}

export interface RegistroAuditoriaImportacion {
  actorId: string | null;
  actorEmail: string | null;
  action: "IMPORTACION_TRACKER_CUOTAS";
  entityType: "ImportacionExcel";
  entityId: string | null;
  ipAddress: string | null;
  metadata: {
    nombreArchivo: string;
    nombreHoja: string;
    fondosProcesados: string[];
    conteos: ConteosImportacion;
  };
}

export interface TxImportacion {
  buscarParticipePorCorreo(correo: string): Promise<ParticipeRegistro | null>;
  crearParticipe(datos: {
    correo: string;
    nombre: string;
    tipoPersona: TipoPersonaCodigo;
    documentoEnmascarado: string;
  }): Promise<ParticipeRegistro>;
  actualizarParticipe(
    id: string,
    datos: {
      nombre: string;
      tipoPersona: TipoPersonaCodigo;
      documentoEnmascarado: string;
    },
  ): Promise<ParticipeRegistro>;

  buscarValorCuota(fondoId: string, fecha: Date): Promise<ValorCuotaRegistro | null>;
  crearValorCuota(datos: {
    fondoId: string;
    fecha: Date;
    moneda: MonedaCodigo;
    valor: Prisma.Decimal;
  }): Promise<ValorCuotaRegistro>;
  actualizarValorCuota(
    id: string,
    datos: { moneda: MonedaCodigo; valor: Prisma.Decimal },
  ): Promise<ValorCuotaRegistro>;

  buscarSuscripcion(participeId: string, fondoId: string): Promise<SuscripcionRegistro | null>;
  crearSuscripcion(datos: {
    participeId: string;
    fondoId: string;
    fecha: Date;
    moneda: MonedaCodigo;
    montoComprometido: Prisma.Decimal;
    cuotas: Prisma.Decimal;
  }): Promise<SuscripcionRegistro>;
  actualizarSuscripcion(
    id: string,
    datos: {
      fecha: Date;
      moneda: MonedaCodigo;
      montoComprometido: Prisma.Decimal;
      cuotas: Prisma.Decimal;
    },
  ): Promise<SuscripcionRegistro>;

  buscarAporte(suscripcionId: string, fecha: Date): Promise<AporteRegistro | null>;
  crearAporte(datos: {
    suscripcionId: string;
    fecha: Date;
    moneda: MonedaCodigo;
    monto: Prisma.Decimal;
    cuotasEmitidas: Prisma.Decimal;
    valorCuotaUsado: Prisma.Decimal;
  }): Promise<AporteRegistro>;
  listarAportesDeSuscripcion(suscripcionId: string): Promise<AporteRegistro[]>;

  registrarAuditoria(datos: RegistroAuditoriaImportacion): Promise<void>;
}

export interface RepositorioImportacion {
  listarFondos(): Promise<FondoReferencia[]>;
  ejecutarEnTransaccion<T>(fn: (tx: TxImportacion) => Promise<T>): Promise<T>;
}

export type CodigoErrorImportacion =
  "PERMISO_DENEGADO" | "ARCHIVO_INVALIDO" | "ARCHIVO_VACIO" | "VALIDACION_FALLIDA";

export class ErrorImportacion extends Error {
  readonly codigo: CodigoErrorImportacion;
  readonly statusHttp: number;
  readonly vistaPrevia?: VistaPreviaImportacionDTO;

  constructor(
    codigo: CodigoErrorImportacion,
    statusHttp: number,
    mensaje: string,
    vistaPrevia?: VistaPreviaImportacionDTO,
  ) {
    super(mensaje);
    this.name = "ErrorImportacion";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
    this.vistaPrevia = vistaPrevia;
  }
}
