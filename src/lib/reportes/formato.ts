import { Prisma } from "@prisma/client";
import type {
  EstadoAbonoCodigo,
  EstadoCierreMensualCodigo,
  EstadoFondoCodigo,
  EstadoOperacionCodigo,
  EstadoSesionComiteCodigo,
  MonedaCodigo,
  ResultadoActaComiteCodigo,
  TipoAbonoCodigo,
  TipoOperacionCodigo,
  TipoPersonaCodigo,
  TipoRentaCodigo,
} from "./types";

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

const PATRON_FORMULA_EXCEL = /^[=+\-@\t\r\n]/;
const PATRON_CONTROL_XML = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const PATRON_CONTROL_ARCHIVO = /[\x00-\x1f\x7f]/g;

export function aDecimal(
  valor: string | number | Prisma.Decimal | null | undefined,
): Prisma.Decimal {
  if (valor === null || valor === undefined) {
    return new Prisma.Decimal(0);
  }
  if (valor instanceof Prisma.Decimal) {
    return valor;
  }
  return new Prisma.Decimal(valor);
}

function agregarSeparadorMiles(entero: string): string {
  const negativo = entero.startsWith("-");
  const digitos = negativo ? entero.slice(1) : entero;
  const conComas = digitos.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negativo ? `-${conComas}` : conComas;
}

export function simboloMoneda(moneda: MonedaCodigo): string {
  return moneda === "PEN" ? "S/" : "US$";
}

export function formatearNumeroDecimal(valor: string | Prisma.Decimal, decimales = 2): string {
  const d = aDecimal(valor).toDecimalPlaces(decimales, Prisma.Decimal.ROUND_HALF_UP);
  const fixed = d.toFixed(decimales);
  const [entero = "0", frac] = fixed.split(".");
  const enteroFmt = agregarSeparadorMiles(entero);
  return decimales > 0 && frac !== undefined ? `${enteroFmt}.${frac}` : enteroFmt;
}

export function formatearMoneda(
  valor: string | Prisma.Decimal,
  moneda: MonedaCodigo,
  decimales = 2,
): string {
  const d = aDecimal(valor).toDecimalPlaces(decimales, Prisma.Decimal.ROUND_HALF_UP);
  const negativo = d.isNegative();
  const abs = d.abs();
  const fixed = abs.toFixed(decimales);
  const [entero = "0", frac] = fixed.split(".");
  const enteroFmt = agregarSeparadorMiles(entero);
  const numeroFmt = decimales > 0 && frac !== undefined ? `${enteroFmt}.${frac}` : enteroFmt;
  const prefijo = simboloMoneda(moneda);
  return negativo ? `-${prefijo} ${numeroFmt}` : `${prefijo} ${numeroFmt}`;
}

export function formatearPorcentaje(
  valor: string | Prisma.Decimal,
  decimales = 2,
  conSigno = false,
): string {
  const d = aDecimal(valor).toDecimalPlaces(decimales, Prisma.Decimal.ROUND_HALF_UP);
  const signo = conSigno && d.greaterThan(0) ? "+" : "";
  return `${signo}${d.toFixed(decimales)} %`;
}

export function formatearFechaIso(fecha: Date): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function formatearFechaUi(fecha: Date): string {
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "ene";
  const anio = fecha.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearFechaDocumento(fecha: Date): string {
  const dia = fecha.getUTCDate();
  const mes = MESES_LARGOS[fecha.getUTCMonth()] ?? "enero";
  const anio = fecha.getUTCFullYear();
  return `${dia} de ${mes} de ${anio}`;
}

export function formatearMesEtiqueta(mesIso: string): string {
  const coincide = /^(\d{4})-(\d{2})$/.exec(mesIso.trim());
  if (!coincide) {
    return mesIso;
  }
  const anio = coincide[1];
  const indice = Number.parseInt(coincide[2] ?? "1", 10) - 1;
  const nombre = MESES_LARGOS[indice] ?? "enero";
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`;
}

export function claveMesDeFecha(fecha: Date): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  return `${anio}-${mes}`;
}

export function enmascararDocumento(documento: string | null | undefined): string {
  if (!documento) {
    return "No registrado";
  }
  const limpio = documento.trim();
  if (!limpio) {
    return "No registrado";
  }
  const soloAlfanum = limpio.replace(/[^a-zA-Z0-9]/g, "");
  if (soloAlfanum.length === 0) {
    return "****";
  }
  const ultimos = soloAlfanum.slice(-4);
  return `****${ultimos}`;
}

export function enmascararCuenta(numeroCuenta: string | null | undefined): string {
  if (!numeroCuenta) {
    return "No registrada";
  }
  const limpio = numeroCuenta.trim();
  if (!limpio) {
    return "No registrada";
  }
  const soloAlfanum = limpio.replace(/[^a-zA-Z0-9]/g, "");
  if (soloAlfanum.length <= 4) {
    return `****${soloAlfanum}`;
  }
  return `****${soloAlfanum.slice(-4)}`;
}

/**
 * Neutraliza cadenas de texto peligrosas para Excel/LibreOffice (inyección de fórmulas).
 * Antepone apóstrofe cuando la cadena inicia con `=`, `+`, `-`, `@`, tabulador o salto de línea.
 */
export function neutralizarCeldaFormula(valor: string | null | undefined): string {
  if (valor === null || valor === undefined) {
    return "";
  }
  const texto = String(valor);
  if (texto.length === 0) {
    return "";
  }
  if (PATRON_FORMULA_EXCEL.test(texto)) {
    return `'${texto}`;
  }
  return texto;
}

/**
 * Escapa estrictamente texto para inserción segura en XML 1.0 (OOXML `.docx`).
 * Elimina caracteres de control inválidos en XML 1.0 y escapa `& < > " '`.
 */
export function escaparXml(valor: string | null | undefined): string {
  if (valor === null || valor === undefined) {
    return "";
  }
  return String(valor)
    .replace(PATRON_CONTROL_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function sanitizarNombreArchivoReporte(nombreCrudo: string): string {
  const soloNombre = nombreCrudo.replace(/\\/g, "/").split("/").pop() ?? "reporte";
  const sinControl = soloNombre.replace(PATRON_CONTROL_ARCHIVO, "").replace(/["';]/g, "").trim();
  const limpio = sinControl
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return limpio.slice(0, 120) || "reporte";
}

export function construirContentDispositionReporte(nombreArchivo: string): string {
  const limpio = sanitizarNombreArchivoReporte(nombreArchivo);
  const codificado = encodeURIComponent(limpio).replace(
    /['()*]/g,
    (caracter) => `%${caracter.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${limpio}"; filename*=UTF-8''${codificado}`;
}

export function etiquetaTipoRenta(tipo: TipoRentaCodigo): string {
  return tipo === "FIJA" ? "Renta fija" : "Renta variable";
}

export function etiquetaEstadoFondo(estado: EstadoFondoCodigo): string {
  switch (estado) {
    case "EN_CAPTACION":
      return "En captación";
    case "ACTIVO":
      return "Activo";
    case "EN_LIQUIDACION":
      return "En liquidación";
    case "LIQUIDADO":
      return "Liquidado";
  }
}

export function etiquetaTipoOperacion(tipo: TipoOperacionCodigo): string {
  switch (tipo) {
    case "PRESTAMO":
      return "Préstamo";
    case "TITULIZACION_VARIABLE_CASCADA":
      return "Titulización variable (cascada)";
    case "TITULIZACION_VARIABLE_PURA":
      return "Titulización variable (pura)";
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

export function etiquetaTipoPersona(tipo: TipoPersonaCodigo): string {
  return tipo === "NATURAL" ? "Persona natural" : "Persona jurídica";
}

export function etiquetaTipoAbono(tipo: TipoAbonoCodigo): string {
  switch (tipo) {
    case "INTERES":
      return "Interés";
    case "CAPITAL":
      return "Capital";
    case "DIVIDENDO":
      return "Dividendo";
  }
}

export function etiquetaEstadoAbono(estado: EstadoAbonoCodigo): string {
  switch (estado) {
    case "PROGRAMADO":
      return "Programado";
    case "PAGADO":
      return "Pagado";
    case "ANULADO":
      return "Anulado";
  }
}

export function etiquetaEstadoCierre(estado: EstadoCierreMensualCodigo): string {
  switch (estado) {
    case "BORRADOR":
      return "Borrador";
    case "APROBADO":
      return "Aprobado";
    case "AJUSTE":
      return "Ajuste";
  }
}

export function etiquetaEstadoSesionComite(estado: EstadoSesionComiteCodigo): string {
  switch (estado) {
    case "PROGRAMADA":
      return "Programada";
    case "EN_CURSO":
      return "En curso";
    case "CERRADA":
      return "Cerrada";
  }
}

export function etiquetaResultadoActa(resultado: ResultadoActaComiteCodigo): string {
  switch (resultado) {
    case "APROBADO":
      return "Aprobado";
    case "APROBADO_CON_CONDICIONES":
      return "Aprobado con condiciones";
    case "RECHAZADO":
      return "Rechazado";
  }
}
