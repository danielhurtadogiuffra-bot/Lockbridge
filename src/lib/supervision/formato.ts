import type { MonedaSupervision } from "./types";

const SIMBOLO_MONEDA: Record<MonedaSupervision, string> = {
  PEN: "S/",
  USD: "US$",
};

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

function insertarSeparadorMiles(parteEntera: string): string {
  return parteEntera.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formatea un valor numérico o decimal usando coma para miles y punto para decimales,
 * con moneda antepuesta separada por espacio (`S/ 50,000.00`, `US$ 75,000.00`).
 */
export function formatearMonedaSupervision(
  monto: string | number | null | undefined,
  moneda: MonedaSupervision | null | undefined,
  decimales = 2,
): string {
  if (monto === null || monto === undefined || monto === "") {
    return "—";
  }
  const crudo = String(monto).trim();
  const match = crudo.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  let signo = "";
  let entera = "";
  let frac = "";

  if (match) {
    signo = match[1] ?? "";
    entera = match[2] ?? "0";
    const fracCruda = match[3] ?? "";
    frac = decimales > 0 ? fracCruda.padEnd(decimales, "0").slice(0, decimales) : "";
  } else {
    const numero = Number(crudo);
    if (!Number.isFinite(numero)) {
      return crudo;
    }
    const fijado = Math.abs(numero).toFixed(decimales);
    signo = numero < 0 ? "-" : "";
    const partes = fijado.split(".");
    entera = partes[0] ?? "0";
    frac = partes[1] ?? "";
  }

  const cuerpo =
    decimales > 0 ? `${insertarSeparadorMiles(entera)}.${frac}` : insertarSeparadorMiles(entera);
  if (!moneda) {
    return `${signo}${cuerpo}`;
  }
  return `${signo}${SIMBOLO_MONEDA[moneda]} ${cuerpo}`;
}

/**
 * Formatea montos grandes de manera compacta (`US$ 1.20 M`, `S/ 500,000`).
 */
export function formatearMonedaCompactaSupervision(
  monto: string | number | null | undefined,
  moneda: MonedaSupervision | null | undefined,
): string {
  if (monto === null || monto === undefined || monto === "") {
    return "—";
  }
  const numero = Number(monto);
  if (!Number.isFinite(numero)) {
    return String(monto);
  }
  const prefijo = moneda ? `${SIMBOLO_MONEDA[moneda]} ` : "";
  const abs = Math.abs(numero);
  const signo = numero < 0 ? "-" : "";

  if (abs >= 1_000_000) {
    return `${signo}${prefijo}${(abs / 1_000_000).toFixed(2)} M`;
  }
  if (abs >= 1_000) {
    return `${signo}${prefijo}${insertarSeparadorMiles(Math.round(abs).toString())}`;
  }
  return formatearMonedaSupervision(monto, moneda, 2);
}

/**
 * Formatea porcentajes con espacio previo al símbolo (`68.00 %`, `16.8 %`).
 */
export function formatearPorcentajeSupervision(
  valor: string | number | null | undefined,
  decimales = 2,
): string {
  if (valor === null || valor === undefined || valor === "") {
    return "—";
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero)) {
    return String(valor);
  }
  const texto = numero.toFixed(decimales);
  const limpio = decimales > 0 ? texto.replace(/\.00$/, "") : texto;
  return `${limpio} %`;
}

/**
 * Formatea una fecha calendario en interfaz (`15 dic 2026`), leyendo componentes UTC
 * para evitar desplazamientos de día en fechas almacenadas a medianoche UTC.
 */
export function formatearFechaUiSupervision(valor: string | Date | null | undefined): string {
  if (!valor) {
    return "—";
  }
  const fecha = typeof valor === "string" ? new Date(valor) : valor;
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "";
  const anio = fecha.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

/**
 * Formatea una fecha y hora para bitácora en zona horaria de Lima (`15 dic 2026, 14:30`).
 */
export function formatearFechaHoraLima(valor: string | Date | null | undefined): string {
  if (!valor) {
    return "—";
  }
  const fecha = typeof valor === "string" ? new Date(valor) : valor;
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(fecha);
  const map = new Map<string, string>();
  for (const parte of partes) {
    map.set(parte.type, parte.value);
  }
  const anio = map.get("year") ?? "";
  const mesNum = Number.parseInt(map.get("month") ?? "1", 10);
  const dia = map.get("day") ?? "";
  const hora = map.get("hour") ?? "00";
  const minuto = map.get("minute") ?? "00";
  const mes = MESES_CORTOS[Math.max(0, Math.min(11, mesNum - 1))] ?? "";
  return `${dia} ${mes} ${anio}, ${hora}:${minuto}`;
}

/**
 * Convierte un periodo `YYYY-MM` en etiqueta corta (`nov 2026`).
 */
export function formatearPeriodoSupervision(periodo: string | null | undefined): string {
  if (!periodo) {
    return "—";
  }
  const match = periodo.trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) {
    return periodo;
  }
  const anio = match[1];
  const mesIdx = Number.parseInt(match[2] ?? "1", 10) - 1;
  return `${MESES_CORTOS[mesIdx] ?? match[2]} ${anio}`;
}

/**
 * Convierte una fecha ISO o Date a `YYYY-MM-DD` (UTC) para inputs `type="date"`.
 */
export function fechaAInputIso(valor: string | Date | null | undefined): string {
  if (!valor) {
    return "";
  }
  const fecha = typeof valor === "string" ? new Date(valor) : valor;
  if (Number.isNaN(fecha.getTime())) {
    return "";
  }
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function etiquetaAccionBitacoraSupervision(action: string): string {
  const mapa: Record<string, string> = {
    SUPERVISION_UMBRALES_LTV_ACTUALIZADOS: "Umbrales LTV actualizados",
    SUPERVISION_CUOTA_CREADA: "Cuota agregada al cronograma",
    SUPERVISION_PAGO_CUOTA_REGISTRADO: "Pago recibido registrado",
    SUPERVISION_GARANTIA_CREADA: "Garantía registrada",
    SUPERVISION_GARANTIA_ACTUALIZADA: "Garantía o tasación actualizada",
    SUPERVISION_REPORTE_SUBIDO: "Reporte del originador registrado",
    SUPERVISION_REPORTE_REVISADO: "Revisión de reporte actualizada",
    SUPERVISION_REPORTE_DESCARGADO: "Reporte del originador descargado",
    SUPERVISION_COMENTARIO_CREADO: "Comentario mensual registrado",
    SUPERVISION_HECHO_RELEVANTE_MARCADO: "Hecho relevante marcado como publicable",
    SUPERVISION_ALERTA_ATENDIDA: "Alerta marcada como atendida",
    SUPERVISION_ALERTAS_SINCRONIZADAS: "Alertas de supervisión sincronizadas",
    FORMALIZACION_DESEMBOLSO_REGISTRADO: "Desembolso registrado",
  };
  return mapa[action] ?? action;
}
