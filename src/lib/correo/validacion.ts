import type { CampoPreferenciaCorreo, PlantillaCorreoCodigo, PreferenciasCorreoDTO } from "./types";
import { esPlantillaCorreo } from "./catalogo";

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CAMPOS_PREFERENCIA: readonly CampoPreferenciaCorreo[] = [
  "oneSheetMensual",
  "avisoProximoAbono",
  "invitacionEntrar",
  "sesionSeguimiento",
  "nuevasOportunidades",
];

export class ErrorCorreo extends Error {
  readonly codigo: string;
  readonly statusHttp: number;

  constructor(mensaje: string, codigo: string, statusHttp = 400) {
    super(mensaje);
    this.name = "ErrorCorreo";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}

export function validarCorreoDestino(correoCrudo: unknown): string {
  if (typeof correoCrudo !== "string") {
    throw new ErrorCorreo("Ingresa un correo electrónico válido.", "CORREO_INVALIDO", 400);
  }
  const correo = correoCrudo.trim().toLowerCase();
  if (!correo || correo.length > 254 || !REGEX_CORREO.test(correo)) {
    throw new ErrorCorreo("Ingresa un correo electrónico válido.", "CORREO_INVALIDO", 400);
  }
  return correo;
}

export function validarPlantillaCorreo(valor: unknown): PlantillaCorreoCodigo {
  if (!esPlantillaCorreo(valor)) {
    throw new ErrorCorreo(
      "La plantilla de correo indicada no es válida.",
      "PLANTILLA_INVALIDA",
      400,
    );
  }
  return valor;
}

export function validarPreferenciasInput(body: unknown): PreferenciasCorreoDTO {
  if (!body || typeof body !== "object") {
    throw new ErrorCorreo("Envía tus preferencias en formato JSON válido.", "DATOS_INVALIDOS", 400);
  }
  const datos = body as Record<string, unknown>;
  const resultado: Record<CampoPreferenciaCorreo, boolean> = {
    oneSheetMensual: true,
    avisoProximoAbono: true,
    invitacionEntrar: true,
    sesionSeguimiento: true,
    nuevasOportunidades: false,
  };

  for (const campo of CAMPOS_PREFERENCIA) {
    const valor = datos[campo];
    if (typeof valor !== "boolean") {
      throw new ErrorCorreo(
        `El campo ${campo} debe ser verdadero o falso.`,
        "PREFERENCIA_INVALIDA",
        400,
      );
    }
    resultado[campo] = valor;
  }

  return resultado;
}

export function validarEnvioPruebaInput(body: unknown): {
  plantilla: PlantillaCorreoCodigo;
  destinatario: string;
} {
  if (!body || typeof body !== "object") {
    throw new ErrorCorreo("Envía la solicitud en formato JSON válido.", "DATOS_INVALIDOS", 400);
  }
  const datos = body as Record<string, unknown>;
  return {
    plantilla: validarPlantillaCorreo(datos.plantilla),
    destinatario: validarCorreoDestino(datos.destinatario),
  };
}

export function validarActualizacionReglaInput(body: unknown): {
  plantilla: PlantillaCorreoCodigo;
  activa: boolean;
} {
  if (!body || typeof body !== "object") {
    throw new ErrorCorreo("Envía la solicitud en formato JSON válido.", "DATOS_INVALIDOS", 400);
  }
  const datos = body as Record<string, unknown>;
  if (typeof datos.activa !== "boolean") {
    throw new ErrorCorreo(
      "Indica si la regla debe quedar activa o pausada.",
      "ESTADO_INVALIDO",
      400,
    );
  }
  return {
    plantilla: validarPlantillaCorreo(datos.plantilla),
    activa: datos.activa,
  };
}
