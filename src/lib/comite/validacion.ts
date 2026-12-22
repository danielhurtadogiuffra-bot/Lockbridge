import { DECISIONES_VOTO_COMITE, ErrorComite, type DecisionVotoComiteCodigo } from "./types";

const CONJUNTO_DECISIONES = new Set<string>(DECISIONES_VOTO_COMITE);

export function validarTextoComite(
  valor: unknown,
  campo: string,
  min: number,
  max: number,
): string {
  if (typeof valor !== "string") {
    throw new ErrorComite(`Ingresa un valor válido para ${campo}.`, "VALIDACION_INVALIDA", 400);
  }
  const limpio = valor.trim();
  if (limpio.length < min || limpio.length > max) {
    throw new ErrorComite(
      `${campo} debe tener entre ${min} y ${max} caracteres.`,
      "VALIDACION_INVALIDA",
      400,
    );
  }
  return limpio;
}

export function validarTextoComiteOpcional(valor: unknown, max: number): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorComite("El texto enviado no es válido.", "VALIDACION_INVALIDA", 400);
  }
  const limpio = valor.trim();
  if (!limpio) {
    return null;
  }
  if (limpio.length > max) {
    throw new ErrorComite(
      `El texto no puede superar los ${max} caracteres.`,
      "VALIDACION_INVALIDA",
      400,
    );
  }
  return limpio;
}

export function validarFechaSesion(valor: unknown): Date {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      throw new ErrorComite("La fecha de la sesión no es válida.", "FECHA_INVALIDA", 400);
    }
    return valor;
  }
  if (typeof valor !== "string" || !valor.trim()) {
    throw new ErrorComite("Indica la fecha y hora de la sesión.", "FECHA_REQUERIDA", 400);
  }
  const fecha = new Date(valor.trim());
  if (Number.isNaN(fecha.getTime())) {
    throw new ErrorComite("La fecha y hora de la sesión no es válida.", "FECHA_INVALIDA", 400);
  }
  return fecha;
}

export function validarDecisionVoto(valor: unknown): DecisionVotoComiteCodigo {
  if (typeof valor !== "string" || !CONJUNTO_DECISIONES.has(valor)) {
    throw new ErrorComite(
      "Selecciona una decisión válida: Aprobar, Aprobar con condiciones o Rechazar.",
      "DECISION_INVALIDA",
      400,
    );
  }
  return valor as DecisionVotoComiteCodigo;
}

export function validarCondicionVoto(
  decision: DecisionVotoComiteCodigo,
  condicionRaw: unknown,
): string | null {
  if (decision === "APROBAR_CON_CONDICIONES") {
    const condicion = typeof condicionRaw === "string" ? condicionRaw.trim() : "";
    if (condicion.length < 5) {
      throw new ErrorComite(
        "Para aprobar con condiciones, indica la condición requerida (mínimo 5 caracteres).",
        "CONDICION_REQUERIDA",
        400,
      );
    }
    if (condicion.length > 1000) {
      throw new ErrorComite(
        "La condición no puede superar los 1,000 caracteres.",
        "CONDICION_INVALIDA",
        400,
      );
    }
    return condicion;
  }

  return validarTextoComiteOpcional(condicionRaw, 1000);
}

export function validarIdsUnicos(valor: unknown, campo: string): string[] {
  if (!Array.isArray(valor)) {
    throw new ErrorComite(`Selecciona al menos una opción en ${campo}.`, "LISTA_INVALIDA", 400);
  }
  const resultado = Array.from(
    new Set(
      valor
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
  return resultado;
}
