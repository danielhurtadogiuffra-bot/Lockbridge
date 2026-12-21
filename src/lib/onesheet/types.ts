import type {
  Decimal,
  EstadoAbonoCodigo,
  EstadoFondoCodigo,
  EstadoOperacionCodigo,
  ImporteMonetario,
  MonedaCodigo,
  TipoAbonoCodigo,
  TipoOperacionCodigo,
  TipoRentaCodigo,
} from "../fondos/types";

export type EstadoReporteMensualCodigo = "BORRADOR" | "PUBLICADO";

export interface BarraOneSheetEditable {
  mes: string;
  mensual: number;
  acumulado: number;
}

export interface IndicadorAvanceEditable {
  etiqueta: string;
  porcentaje: number;
  subtitulo: string;
}

export interface IndicadoresOneSheetEditables {
  tituloGrafico: string;
  barras: BarraOneSheetEditable[];
  tituloTabla: string;
  columnasTabla: string[];
  filasEjecucion: string[][];
  tituloAvance: string;
  indicadoresAvance: IndicadorAvanceEditable[];
  ltvPorcentaje: number | null;
  notaPie: string;
}

export interface ComposicionOperacionItem {
  operacionId: string;
  nombre: string;
  tipo: TipoOperacionCodigo;
  estado: EstadoOperacionCodigo;
  monto: Decimal;
  moneda: MonedaCodigo;
  porcentaje: Decimal;
}

export interface IndicadoresAutomaticosFondo {
  mes: string;
  moneda: MonedaCodigo;
  fechaCorte: Date | null;
  patrimonioTotal: ImporteMonetario;
  cuotasVigentes: Decimal;
  valorCuotaMes: Decimal | null;
  valorCuotaAnterior: Decimal | null;
  variacionMensualPorcentaje: Decimal | null;
  rendimientoAcumuladoPorcentaje: Decimal | null;
  numeroParticipes: number;
  abonosPagadosMes: ImporteMonetario;
  cantidadAbonosPagadosMes: number;
  abonosProgramadosMes: ImporteMonetario;
  cantidadAbonosProgramadosMes: number;
  composicionPorOperacion: ComposicionOperacionItem[];
  montoOperacionesTotal: ImporteMonetario;
}

export interface FondoOneSheetResumen {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
  plazoMeses: number;
  tasaObjetivo: Decimal;
  fechaInicio: Date;
}

export interface MovimientoInversionMes {
  fecha: Date;
  concepto: string;
  monto: ImporteMonetario;
  estado: EstadoAbonoCodigo | "REGISTRADO";
}

export interface ResumenInversionParticipe {
  participeNombre: string;
  moneda: MonedaCodigo;
  cuotas: Decimal;
  aportado: ImporteMonetario;
  valorActual: ImporteMonetario;
  utilidadCobrada: ImporteMonetario;
  capitalDevuelto: ImporteMonetario;
  movimientosMes: MovimientoInversionMes[];
}

export interface DatosOneSheet {
  reporteId: string;
  mes: string;
  estado: EstadoReporteMensualCodigo;
  resumenEjecutivo: string;
  publicadoEn: Date | null;
  publicadoPorCorreo: string | null;
  fondo: FondoOneSheetResumen;
  editables: IndicadoresOneSheetEditables;
  automaticos: IndicadoresAutomaticosFondo;
  miInversion?: ResumenInversionParticipe | null;
}

export interface ComposicionOperacionVista {
  operacionId: string;
  nombre: string;
  tipo: TipoOperacionCodigo;
  estado: EstadoOperacionCodigo;
  monto: string;
  moneda: MonedaCodigo;
  porcentaje: string;
}

export interface IndicadoresAutomaticosVista {
  mes: string;
  moneda: MonedaCodigo;
  fechaCorte: string | null;
  patrimonioTotal: { monto: string; moneda: MonedaCodigo };
  cuotasVigentes: string;
  valorCuotaMes: string | null;
  valorCuotaAnterior: string | null;
  variacionMensualPorcentaje: string | null;
  rendimientoAcumuladoPorcentaje: string | null;
  numeroParticipes: number;
  abonosPagadosMes: { monto: string; moneda: MonedaCodigo };
  cantidadAbonosPagadosMes: number;
  abonosProgramadosMes: { monto: string; moneda: MonedaCodigo };
  cantidadAbonosProgramadosMes: number;
  composicionPorOperacion: ComposicionOperacionVista[];
  montoOperacionesTotal: { monto: string; moneda: MonedaCodigo };
}

export interface FondoOneSheetVista {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
  plazoMeses: number;
  tasaObjetivo: string;
  fechaInicio: string;
}

export interface MovimientoInversionMesVista {
  fecha: string;
  concepto: string;
  monto: { monto: string; moneda: MonedaCodigo };
  estado: EstadoAbonoCodigo | "REGISTRADO";
}

export interface ResumenInversionParticipeVista {
  participeNombre: string;
  moneda: MonedaCodigo;
  cuotas: string;
  aportado: { monto: string; moneda: MonedaCodigo };
  valorActual: { monto: string; moneda: MonedaCodigo };
  utilidadCobrada: { monto: string; moneda: MonedaCodigo };
  capitalDevuelto: { monto: string; moneda: MonedaCodigo };
  movimientosMes: MovimientoInversionMesVista[];
}

export interface DatosOneSheetVista {
  reporteId: string;
  mes: string;
  estado: EstadoReporteMensualCodigo;
  resumenEjecutivo: string;
  publicadoEn: string | null;
  publicadoPorCorreo: string | null;
  fondo: FondoOneSheetVista;
  editables: IndicadoresOneSheetEditables;
  automaticos: IndicadoresAutomaticosVista;
  miInversion?: ResumenInversionParticipeVista | null;
}

export interface CalculoFondoOneSheetInput {
  mes: string;
  moneda: MonedaCodigo;
  valoresCuota: readonly {
    fecha: Date;
    valor: Decimal;
    moneda: MonedaCodigo;
  }[];
  suscripciones: readonly {
    participeId: string;
    cuotas: Decimal;
    moneda: MonedaCodigo;
  }[];
  abonos: readonly {
    fechaProgramada: Date;
    fechaPagada: Date | null;
    tipo: TipoAbonoCodigo;
    moneda: MonedaCodigo;
    monto: Decimal;
    estado: EstadoAbonoCodigo;
  }[];
  operaciones: readonly {
    id: string;
    nombre: string;
    tipo: TipoOperacionCodigo;
    estado: EstadoOperacionCodigo;
    monto: Decimal;
    moneda: MonedaCodigo;
  }[];
}
