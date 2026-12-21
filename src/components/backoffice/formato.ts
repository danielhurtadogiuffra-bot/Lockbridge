import type { LbBadgeVariant } from "@/components/ui";
import type {
  EstadoAbonoCodigo,
  EstadoFondoCodigo,
  EstadoOperacionCodigo,
  MonedaCodigo,
  TipoAbonoCodigo,
  TipoOperacionCodigo,
  TipoPersonaCodigo,
  TipoRentaCodigo,
} from "@/lib/fondos";

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "set",
  "oct",
  "nov",
  "dic",
] as const;

export const SIMBOLO_MONEDA: Record<MonedaCodigo, string> = {
  PEN: "S/",
  USD: "US$",
};

export const ETIQUETA_MONEDA: Record<MonedaCodigo, string> = {
  PEN: "Soles (PEN)",
  USD: "Dólares (USD)",
};

export const ETIQUETA_TIPO_RENTA: Record<TipoRentaCodigo, string> = {
  FIJA: "Renta fija",
  VARIABLE: "Renta variable",
};

export const ETIQUETA_ESTADO_FONDO: Record<EstadoFondoCodigo, string> = {
  EN_CAPTACION: "En captación",
  ACTIVO: "Activo",
  EN_LIQUIDACION: "En liquidación",
  LIQUIDADO: "Liquidado",
};

export const VARIANTE_ESTADO_FONDO: Record<EstadoFondoCodigo, LbBadgeVariant> = {
  EN_CAPTACION: "info",
  ACTIVO: "success",
  EN_LIQUIDACION: "warning",
  LIQUIDADO: "neutral",
};

export const ETIQUETA_TIPO_OPERACION: Record<TipoOperacionCodigo, string> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable (cascada)",
  TITULIZACION_VARIABLE_PURA: "Titulización variable (pura)",
  TITULIZACION_FIJA: "Titulización fija",
};

export const ETIQUETA_ESTADO_OPERACION: Record<EstadoOperacionCodigo, string> = {
  EN_EVALUACION: "En evaluación",
  EN_COMITE: "En comité",
  VIGENTE: "Vigente",
  EN_VIGILANCIA: "En vigilancia",
  PAGADA: "Pagada",
};

export const VARIANTE_ESTADO_OPERACION: Record<EstadoOperacionCodigo, LbBadgeVariant> = {
  EN_EVALUACION: "info",
  EN_COMITE: "info",
  VIGENTE: "success",
  EN_VIGILANCIA: "warning",
  PAGADA: "neutral",
};

export const ETIQUETA_TIPO_PERSONA: Record<TipoPersonaCodigo, string> = {
  NATURAL: "Persona natural",
  JURIDICA: "Persona jurídica",
};

export const ETIQUETA_TIPO_ABONO: Record<TipoAbonoCodigo, string> = {
  INTERES: "Interés",
  CAPITAL: "Capital",
  DIVIDENDO: "Dividendo",
};

export const ETIQUETA_ESTADO_ABONO: Record<EstadoAbonoCodigo, string> = {
  PROGRAMADO: "Programado",
  PAGADO: "Pagado",
  ANULADO: "Anulado",
};

export const VARIANTE_ESTADO_ABONO: Record<EstadoAbonoCodigo, LbBadgeVariant> = {
  PROGRAMADO: "info",
  PAGADO: "success",
  ANULADO: "danger",
};

function separarSignoYDecimal(valor: string): {
  negativo: boolean;
  esCero: boolean;
  entero: string;
  fraccion: string;
} {
  const limpio = valor.trim();
  const negativo = limpio.startsWith("-");
  const sinSigno = negativo || limpio.startsWith("+") ? limpio.slice(1) : limpio;
  const [enteroCrudo = "0", fraccionCruda = ""] = sinSigno.split(".");
  const enteroLimpio = enteroCrudo.replace(/^0+(?=\d)/, "") || "0";
  const esCero = enteroLimpio === "0" && /^0*$/.test(fraccionCruda);

  return {
    negativo: esCero ? false : negativo,
    esCero,
    entero: enteroLimpio,
    fraccion: fraccionCruda,
  };
}

function agruparMiles(entero: string): string {
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formatea una cadena decimal sin convertir a punto flotante.
 * Ejemplo: `formatearDecimal("1284500.5", 2)` -> `"1,284,500.50"`.
 */
export function formatearDecimal(valor: string, decimales = 2): string {
  const { negativo, entero, fraccion } = separarSignoYDecimal(valor);
  const enteroFormateado = agruparMiles(entero);
  const prefijo = negativo ? "−" : "";

  if (decimales <= 0) {
    return `${prefijo}${enteroFormateado}`;
  }

  const fraccionAjustada = fraccion.slice(0, decimales).padEnd(decimales, "0");
  return `${prefijo}${enteroFormateado}.${fraccionAjustada}`;
}

/**
 * Formatea un monto monetario con moneda explícita (`S/` o `US$`) sin usar `float`.
 * Ejemplo: `formatearMonto("1284500.00", "PEN")` -> `"S/ 1,284,500.00"`.
 */
export function formatearMonto(
  valor: string,
  moneda: MonedaCodigo,
  opciones?: { mostrarSigno?: boolean },
): string {
  const { negativo, esCero, entero, fraccion } = separarSignoYDecimal(valor);
  const numero = `${agruparMiles(entero)}.${fraccion.slice(0, 2).padEnd(2, "0")}`;
  const simbolo = SIMBOLO_MONEDA[moneda];

  if (negativo) {
    return `− ${simbolo} ${numero}`;
  }
  if (opciones?.mostrarSigno && !esCero) {
    return `+ ${simbolo} ${numero}`;
  }
  return `${simbolo} ${numero}`;
}

/**
 * Formatea un porcentaje en el estilo de marca (`14.50 %`).
 */
export function formatearPorcentaje(
  valor: string,
  opciones?: { decimales?: number; mostrarSigno?: boolean },
): string {
  const decimales = opciones?.decimales ?? 2;
  const { negativo, esCero, entero, fraccion } = separarSignoYDecimal(valor);
  const numero = `${agruparMiles(entero)}.${fraccion.slice(0, decimales).padEnd(decimales, "0")}`;

  if (negativo) {
    return `−${numero} %`;
  }
  if (opciones?.mostrarSigno && !esCero) {
    return `+${numero} %`;
  }
  return `${numero} %`;
}

/**
 * Formatea una fecha ISO UTC en formato de interfaz peruana (`15 dic 2026`).
 */
export function formatearFechaCorta(fechaIso: string): string {
  const match = fechaIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return fechaIso;
  }
  const anio = match[1];
  const mesIndex = Number.parseInt(match[2] ?? "1", 10) - 1;
  const dia = Number.parseInt(match[3] ?? "1", 10);
  const mes = MESES_CORTOS[mesIndex] ?? "";
  return `${dia} ${mes} ${anio}`;
}

/**
 * Formatea una fecha ISO UTC en etiqueta mensual corta (`nov 2026`).
 */
export function formatearMesCorto(fechaIso: string): string {
  const match = fechaIso.match(/^(\d{4})-(\d{2})/);
  if (!match) {
    return fechaIso;
  }
  const anio = match[1];
  const mesIndex = Number.parseInt(match[2] ?? "1", 10) - 1;
  const mes = MESES_CORTOS[mesIndex] ?? "";
  return `${mes} ${anio}`;
}
