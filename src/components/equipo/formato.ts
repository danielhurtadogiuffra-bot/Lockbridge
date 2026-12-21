import type { LbBadgeVariant } from "@/components/ui";
import type {
  EstadoItemSolicitudCodigo,
  EtapaOperacionCodigo,
  MonedaOriginacion,
} from "@/lib/originacion";

const FORMATO_MONEDA: Record<MonedaOriginacion, string> = {
  PEN: "S/",
  USD: "US$",
};

export function formatearMontoOriginacion(
  monto: string | number,
  moneda: MonedaOriginacion | null,
): string {
  const numero = Number(monto);
  if (!Number.isFinite(numero)) {
    return String(monto);
  }
  const cuerpo = new Intl.NumberFormat("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numero);
  if (!moneda) {
    return cuerpo;
  }
  return `${FORMATO_MONEDA[moneda]} ${cuerpo}`;
}

export function formatearMontoCompacto(
  monto: string | number,
  moneda: MonedaOriginacion | null,
): string {
  const numero = Number(monto);
  if (!Number.isFinite(numero)) {
    return String(monto);
  }
  const prefijo = moneda ? `${FORMATO_MONEDA[moneda]} ` : "";
  if (Math.abs(numero) >= 1_000_000) {
    const enMillones = new Intl.NumberFormat("es-PE", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }).format(numero / 1_000_000);
    return `${prefijo}${enMillones} M`;
  }
  if (Math.abs(numero) >= 1_000) {
    const enMiles = new Intl.NumberFormat("es-PE", {
      maximumFractionDigits: 0,
    }).format(numero);
    return `${prefijo}${enMiles}`;
  }
  return formatearMontoOriginacion(numero, moneda);
}

export function formatearFechaCorta(iso: string | Date): string {
  const fecha = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(fecha);
}

export function formatearFechaHora(iso: string | Date): string {
  const fecha = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(fecha);
}

export function formatearTamanoArchivo(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function varianteBadgeEtapa(etapa: EtapaOperacionCodigo): LbBadgeVariant {
  switch (etapa) {
    case "DESEMBOLSADO":
      return "success";
    case "FORMALIZACION":
    case "COMITE":
      return "info";
    case "EVALUACION":
      return "warning";
    case "INFORMACION":
    case "PROSPECTO":
      return "neutral";
  }
}

export function varianteBadgeItem(estado: EstadoItemSolicitudCodigo): LbBadgeVariant {
  switch (estado) {
    case "APROBADO":
      return "success";
    case "OBSERVADO":
      return "danger";
    case "ENTREGADO":
      return "info";
    case "PENDIENTE":
      return "neutral";
  }
}

const ETIQUETA_ACCION_BITACORA: Record<string, string> = {
  OPERACION_CREADA: "Operación creada",
  OPERACION_ACTUALIZADA: "Resumen actualizado",
  OPERACION_FONDO_ASIGNADO: "Fondo destino asignado",
  OPERACION_EVALUACION_GUARDADA: "Métricas de evaluación guardadas",
  OPERACION_ARCHIVO_EVALUACION_SUBIDO: "Archivo de evaluación adjuntado",
  OPERACION_ENVIADA_A_COMITE: "Operación enviada a comité",
  SOLICITUD_ITEM_DOCUMENTO_SUBIDO: "Documento cargado en solicitud",
  SOLICITUD_ITEM_REVISADO: "Ítem de solicitud revisado",
  ORIGINADOR_CREADO: "Originador registrado",
};

export function etiquetaAccionBitacora(action: string): string {
  return ETIQUETA_ACCION_BITACORA[action] ?? action;
}

export function porcentajeSeguro(parte: number, total: number): number {
  if (!Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((parte / total) * 1000) / 10));
}
