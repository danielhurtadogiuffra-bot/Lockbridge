export const DECISIONES_VOTO_COMITE = ["APROBAR", "APROBAR_CON_CONDICIONES", "RECHAZAR"] as const;

export type DecisionVotoComiteCodigo = (typeof DECISIONES_VOTO_COMITE)[number];

export const RESULTADOS_ACTA_COMITE = [
  "APROBADO",
  "APROBADO_CON_CONDICIONES",
  "RECHAZADO",
] as const;

export type ResultadoActaComiteCodigo = (typeof RESULTADOS_ACTA_COMITE)[number];

export const ESTADOS_SESION_COMITE = ["PROGRAMADA", "EN_CURSO", "CERRADA"] as const;

export type EstadoSesionComiteCodigo = (typeof ESTADOS_SESION_COMITE)[number];

export type ResultadoCalculoVotacion =
  "SIN_MIEMBROS" | "PENDIENTE" | "EMPATE" | ResultadoActaComiteCodigo;

export const ETIQUETA_DECISION_VOTO: Record<DecisionVotoComiteCodigo, string> = {
  APROBAR: "Aprueba",
  APROBAR_CON_CONDICIONES: "Aprueba con condiciones",
  RECHAZAR: "Rechaza",
};

export const ETIQUETA_RESULTADO_ACTA: Record<ResultadoActaComiteCodigo, string> = {
  APROBADO: "Aprobado",
  APROBADO_CON_CONDICIONES: "Aprobado con condiciones",
  RECHAZADO: "Rechazado",
};

export const ETIQUETA_ESTADO_SESION: Record<EstadoSesionComiteCodigo, string> = {
  PROGRAMADA: "Programada",
  EN_CURSO: "En curso",
  CERRADA: "Cerrada",
};

export const EXTENSIONES_PRESENTACION_PERMITIDAS = [".pptx", ".ppt", ".pdf", ".html"] as const;

export class ErrorComite extends Error {
  readonly codigo: string;
  readonly statusHttp: number;

  constructor(mensaje: string, codigo = "ERROR_COMITE", statusHttp = 400) {
    super(mensaje);
    this.name = "ErrorComite";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}
