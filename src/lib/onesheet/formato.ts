import type {
  EstadoAbonoCodigo,
  EstadoOperacionCodigo,
  MonedaCodigo,
  TipoAbonoCodigo,
  TipoOperacionCodigo,
  TipoRentaCodigo,
} from "../fondos/types";
import type { EstadoReporteMensualCodigo } from "./types";

const MESES_LARGOS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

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

export function simboloMoneda(moneda: MonedaCodigo): string {
  return moneda === "PEN" ? "S/" : "US$";
}

function agregarSeparadorMiles(entero: string): string {
  const negativo = entero.startsWith("-");
  const digitos = negativo ? entero.slice(1) : entero;
  const conComas = digitos.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negativo ? `-${conComas}` : conComas;
}

function normalizarCadenaNumerica(
  valor: string | number | { toFixed: (decimales?: number) => string },
  decimales: number,
): string {
  if (typeof valor === "string") {
    const limpio = valor.trim();
    const coincide = /^(-?\d+)(?:\.(\d+))?$/.exec(limpio);
    if (coincide) {
      const entero = coincide[1] ?? "0";
      const frac = coincide[2] ?? "";
      if (decimales <= 0) {
        return entero;
      }
      return `${entero}.${frac.padEnd(decimales, "0").slice(0, decimales)}`;
    }
    const numerico = Number(limpio);
    return Number.isFinite(numerico) ? numerico.toFixed(decimales) : (0).toFixed(decimales);
  }
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? valor.toFixed(decimales) : (0).toFixed(decimales);
  }
  return valor.toFixed(decimales);
}

export function formatearNumero(
  valor: string | number | { toFixed: (decimales?: number) => string },
  decimales = 2,
): string {
  const fixed = normalizarCadenaNumerica(valor, decimales);
  const [entero = "0", frac] = fixed.split(".");
  const enteroFmt = agregarSeparadorMiles(entero);
  return frac !== undefined && decimales > 0 ? `${enteroFmt}.${frac}` : enteroFmt;
}

export function formatearMoneda(
  valor: string | number | { toFixed: (decimales?: number) => string },
  moneda: MonedaCodigo,
  decimales = 2,
): string {
  const prefijo = simboloMoneda(moneda);
  const fixed = normalizarCadenaNumerica(valor, decimales);
  const negativo = fixed.startsWith("-");
  const absoluto = negativo ? fixed.slice(1) : fixed;
  const [entero = "0", frac] = absoluto.split(".");
  const enteroFmt = agregarSeparadorMiles(entero);
  const numeroFmt = frac !== undefined && decimales > 0 ? `${enteroFmt}.${frac}` : enteroFmt;
  return negativo ? `-${prefijo} ${numeroFmt}` : `${prefijo} ${numeroFmt}`;
}

export function formatearMonedaCompacta(valor: string | number, moneda: MonedaCodigo): string {
  const numero = typeof valor === "string" ? Number(valor) : valor;
  const prefijo = simboloMoneda(moneda);
  if (!Number.isFinite(numero)) {
    return `${prefijo} 0`;
  }
  const abs = Math.abs(numero);
  const signo = numero < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    return `${signo}${prefijo} ${(abs / 1_000_000).toFixed(2)} M`;
  }
  if (abs >= 1_000) {
    return `${signo}${prefijo} ${(abs / 1_000).toFixed(0)} K`;
  }
  return `${signo}${prefijo} ${abs.toFixed(0)}`;
}

export function formatearPorcentaje(
  valor: string | number | { toFixed: (decimales?: number) => string },
  decimales = 2,
  incluirSignoPositivo = false,
): string {
  const fixed = normalizarCadenaNumerica(valor, decimales);
  const numerico = Number(fixed);
  const signo = incluirSignoPositivo && numerico > 0 ? "+" : "";
  return `${signo}${fixed} %`;
}

export function formatearMesLargo(mes: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes.trim());
  if (!match) {
    return mes;
  }
  const anio = match[1];
  const idx = Number(match[2]) - 1;
  const nombre = MESES_LARGOS[idx] ?? mes;
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`;
}

export function formatearMesCorto(mes: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes.trim());
  if (!match) {
    return mes;
  }
  const anio = match[1];
  const idx = Number(match[2]) - 1;
  return `${MESES_CORTOS[idx] ?? mes} ${anio}`;
}

function parsearFechaUtc(fecha: Date | string): Date | null {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatearFechaInterfaz(fecha: Date | string): string {
  const d = parsearFechaUtc(fecha);
  if (!d) {
    return "—";
  }
  const dia = d.getUTCDate();
  const mes = MESES_CORTOS[d.getUTCMonth()] ?? "";
  const anio = d.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearFechaDocumento(fecha: Date | string): string {
  const d = parsearFechaUtc(fecha);
  if (!d) {
    return "—";
  }
  const dia = d.getUTCDate();
  const mes = MESES_LARGOS[d.getUTCMonth()] ?? "";
  const anio = d.getUTCFullYear();
  return `${dia} de ${mes} de ${anio}`;
}

export function etiquetaTipoOperacion(tipo: TipoOperacionCodigo): string {
  switch (tipo) {
    case "PRESTAMO":
      return "Préstamo";
    case "TITULIZACION_VARIABLE_CASCADA":
      return "Titulización variable con cascada";
    case "TITULIZACION_VARIABLE_PURA":
      return "Titulización variable pura";
    case "TITULIZACION_FIJA":
      return "Titulización fija";
  }
}

export function etiquetaEstadoOperacion(estado: EstadoOperacionCodigo): string {
  switch (estado) {
    case "EN_EVALUACION":
      return "En evaluación";
    case "EN_COMITE":
      return "En comité";
    case "VIGENTE":
      return "Vigente";
    case "EN_VIGILANCIA":
      return "En vigilancia";
    case "PAGADA":
      return "Pagada";
  }
}

export function etiquetaTipoRenta(tipo: TipoRentaCodigo): string {
  return tipo === "FIJA" ? "Renta fija" : "Renta variable";
}

export function etiquetaEstadoReporte(estado: EstadoReporteMensualCodigo): string {
  return estado === "PUBLICADO" ? "Publicado" : "Borrador";
}

export function etiquetaTipoAbono(tipo: TipoAbonoCodigo): string {
  switch (tipo) {
    case "INTERES":
      return "Interés";
    case "CAPITAL":
      return "Devolución de capital";
    case "DIVIDENDO":
      return "Dividendo";
  }
}

export function etiquetaEstadoAbono(estado: EstadoAbonoCodigo | "REGISTRADO"): string {
  switch (estado) {
    case "PAGADO":
      return "Pagado";
    case "PROGRAMADO":
      return "Programado";
    case "ANULADO":
      return "Anulado";
    case "REGISTRADO":
      return "Registrado";
  }
}

export function sanitizarNombreArchivo(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
