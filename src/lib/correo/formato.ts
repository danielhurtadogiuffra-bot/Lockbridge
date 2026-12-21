const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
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
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

export function escaparHtml(valor: string): string {
  return valor
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatearFechaCortaCorreo(fecha: Date): string {
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "ene";
  const anio = fecha.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearFechaLargaCorreo(fecha: Date): string {
  const dia = fecha.getUTCDate();
  const mes = MESES_LARGOS[fecha.getUTCMonth()] ?? "enero";
  const anio = fecha.getUTCFullYear();
  return `${dia} de ${mes} de ${anio}`;
}

export function formatearMesLargoCorreo(mesIso: string): string {
  const coincidencia = /^(\d{4})-(\d{2})$/.exec(mesIso.trim());
  if (!coincidencia) {
    return mesIso;
  }
  const anio = Number(coincidencia[1]);
  const mesIndice = Number(coincidencia[2]) - 1;
  const mesNombre = MESES_LARGOS[mesIndice] ?? "enero";
  return `${mesNombre} de ${anio}`;
}

export function formatearFechaHoraLimaCorreo(fecha: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(fecha)
    .replace(/\./g, "");
}

export function formatearMonedaCorreo(montoTexto: string, moneda: "PEN" | "USD"): string {
  const numero = Number(montoTexto);
  const simbolo = moneda === "PEN" ? "S/" : "US$";
  if (!Number.isFinite(numero)) {
    return `${simbolo} ${montoTexto}`;
  }
  const conDecimales = Math.abs(numero % 1) > 0.0001;
  const formateado = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: conDecimales ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(numero);
  return `${simbolo} ${formateado}`;
}

export function formatearPorcentajeCorreo(valor: number, decimales = 1, signo = false): string {
  const prefijo = signo && valor > 0 ? "+" : "";
  return `${prefijo}${valor.toFixed(decimales)} %`;
}

export function redactarTokenEnTexto(contenido: string): string {
  return contenido.replace(/([?&]token=)[^&\s"'<>]+/gi, "$1[protegido]");
}

export function normalizarUrlBase(urlBase: string): string {
  const limpia = urlBase.trim().replace(/\/+$/, "");
  if (limpia.startsWith("https://") || limpia.startsWith("http://")) {
    return limpia;
  }
  return "https://app.lockbridge.pe";
}
