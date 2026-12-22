import type {
  CategoriaGastoBancario,
  EstadoConciliacionMovimiento,
  NivelConfianzaConciliacion,
  TipoVinculoConciliacion,
} from "./types";

export const CATEGORIAS_GASTO_BANCARIO: readonly {
  codigo: CategoriaGastoBancario;
  etiqueta: string;
}[] = [
  { codigo: "ITF", etiqueta: "ITF (Impuesto a las transacciones financieras)" },
  { codigo: "COMISION_BANCARIA", etiqueta: "Comisión bancaria" },
  { codigo: "MANTENIMIENTO_CUENTA", etiqueta: "Mantenimiento de cuenta" },
  { codigo: "PORTES", etiqueta: "Portes y envíos" },
  { codigo: "OTRO_GASTO_BANCARIO", etiqueta: "Otro gasto bancario" },
] as const;

export const ETIQUETA_ESTADO_CONCILIACION: Record<EstadoConciliacionMovimiento, string> = {
  PENDIENTE: "Por confirmar",
  CONCILIADO: "Conciliado",
  GASTO_BANCARIO: "Gasto bancario",
};

export const ETIQUETA_CONFIANZA_CONCILIACION: Record<NivelConfianzaConciliacion, string> = {
  ALTA: "Confianza alta",
  MEDIA: "Confianza media",
  BAJA: "Confianza baja",
};

export const ETIQUETA_TIPO_VINCULO: Record<TipoVinculoConciliacion, string> = {
  APORTE: "Aporte",
  SOLICITUD_SUSCRIPCION: "Solicitud de suscripción",
  ABONO: "Abono a partícipe",
  CUOTA_PROYECTO: "Cuota de proyecto",
  GASTO_BANCARIO: "Gasto bancario",
};

export const ETIQUETA_CATEGORIA_GASTO: Record<string, string> = {
  ITF: "ITF",
  COMISION_BANCARIA: "Comisión bancaria",
  MANTENIMIENTO_CUENTA: "Mantenimiento de cuenta",
  PORTES: "Portes",
  OTRO_GASTO_BANCARIO: "Otro gasto bancario",
};

export const CODIGOS_CATEGORIA_GASTO = new Set<string>(
  CATEGORIAS_GASTO_BANCARIO.map((c) => c.codigo),
);
