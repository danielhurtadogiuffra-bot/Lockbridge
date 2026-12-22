import crypto from "node:crypto";

export const PREFIJO_VERIFICACION_CORREO = "registro-correo:";
export const DURACION_VERIFICACION_HORAS = 24;
const MS_POR_HORA = 60 * 60 * 1000;

export interface TokenVerificacionGenerado {
  token: string;
  tokenHash: string;
}

export function hashearTokenVerificacion(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function generarTokenVerificacion(): TokenVerificacionGenerado {
  const token = crypto.randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashearTokenVerificacion(token),
  };
}

export function construirIdentifierVerificacion(usuarioId: string): string {
  return `${PREFIJO_VERIFICACION_CORREO}${usuarioId}`;
}

export function extraerUsuarioIdDeIdentifier(identifier: string): string | null {
  if (!identifier.startsWith(PREFIJO_VERIFICACION_CORREO)) {
    return null;
  }
  const usuarioId = identifier.slice(PREFIJO_VERIFICACION_CORREO.length).trim();
  return usuarioId || null;
}

export function calcularExpiracionVerificacion(ahora: Date = new Date()): Date {
  return new Date(ahora.getTime() + DURACION_VERIFICACION_HORAS * MS_POR_HORA);
}

export function construirEnlaceVerificacion(baseUrl: string, token: string): string {
  const baseLimpia = baseUrl.trim().replace(/\/+$/, "");
  return `${baseLimpia}/verificar-correo?token=${encodeURIComponent(token)}`;
}
