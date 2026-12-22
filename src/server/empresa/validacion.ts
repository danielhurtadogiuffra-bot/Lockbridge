import {
  type BloqueSolicitudEmpresa,
  ErrorEmpresa,
  type EstadoItemSolicitudEmpresa,
  type EstadoReporteEmpresa,
  type EtapaOperacionEmpresa,
  type MonedaEmpresa,
  type TipoOperacionEmpresa,
} from "./types";

const PATRON_PERIODO_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const PATRON_CONTROL = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

export const ETIQUETA_TIPO_OPERACION_EMPRESA: Record<TipoOperacionEmpresa, string> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable (cascada)",
  TITULIZACION_VARIABLE_PURA: "Titulización variable (pura)",
  TITULIZACION_FIJA: "Titulización fija",
};

export const ETIQUETA_ETAPA_EMPRESA: Record<EtapaOperacionEmpresa, string> = {
  PROSPECTO: "Inicio",
  INFORMACION: "Carga de información",
  EVALUACION: "En revisión",
  COMITE: "En revisión",
  FORMALIZACION: "Formalización",
  DESEMBOLSADO: "Vigente",
};

export const ETIQUETA_BLOQUE_EMPRESA: Record<BloqueSolicitudEmpresa, string> = {
  EMPRESA: "Empresa",
  PLAFT: "PLAFT",
  PROYECTO: "Proyecto",
};

export const ETIQUETA_ESTADO_ITEM_EMPRESA: Record<EstadoItemSolicitudEmpresa, string> = {
  PENDIENTE: "Pendiente",
  ENTREGADO: "Entregado",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
};

export const ETIQUETA_ESTADO_REPORTE_EMPRESA: Record<EstadoReporteEmpresa, string> = {
  FALTANTE: "Faltante",
  POR_REVISAR: "Por revisar",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
};

export function validarPeriodoMensual(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorEmpresa("Selecciona un periodo válido (AAAA-MM).", "PERIODO_INVALIDO", 400);
  }
  const limpio = valor.trim();
  if (!PATRON_PERIODO_MES.test(limpio)) {
    throw new ErrorEmpresa(
      "El periodo debe tener el formato AAAA-MM (por ejemplo, 2026-11).",
      "PERIODO_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarNombreReporte(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorEmpresa("Ingresa el título del reporte mensual.", "NOMBRE_INVALIDO", 400);
  }
  const limpio = valor.replace(PATRON_CONTROL, "").replace(/\s+/g, " ").trim();
  if (limpio.length < 2 || limpio.length > 160) {
    throw new ErrorEmpresa(
      "El título del reporte debe tener entre 2 y 160 caracteres.",
      "NOMBRE_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function periodoMesAnteriorLima(ahora: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
  });
  const partes = formatter.formatToParts(ahora);
  const anio = Number(partes.find((p) => p.type === "year")?.value ?? ahora.getUTCFullYear());
  const mes = Number(partes.find((p) => p.type === "month")?.value ?? ahora.getUTCMonth() + 1);
  if (mes === 1) {
    return `${anio - 1}-12`;
  }
  return `${anio}-${String(mes - 1).padStart(2, "0")}`;
}

export function formatearMontoEmpresa(montoTexto: string, moneda: MonedaEmpresa): string {
  const numero = Number(montoTexto);
  const simbolo = moneda === "PEN" ? "S/" : "US$";
  if (!Number.isFinite(numero)) {
    return `${simbolo} ${montoTexto}`;
  }
  const formateado = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numero);
  return `${simbolo} ${formateado}`;
}

export function formatearFechaEmpresa(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
    .format(fecha)
    .replace(/\./g, "");
}

export function formatearPeriodoEmpresa(periodo: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(periodo.trim());
  if (!match) {
    return periodo;
  }
  const anio = Number(match[1]);
  const mes = Number(match[2]);
  const fecha = new Date(Date.UTC(anio, mes - 1, 15));
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  })
    .format(fecha)
    .replace(/\./g, "");
}

export function formatearTamanoArchivo(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
