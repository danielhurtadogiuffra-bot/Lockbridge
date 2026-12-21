import crypto from "node:crypto";

export const DURACION_INVITACION_HORAS = 72;
const MS_POR_HORA = 60 * 60 * 1000;

export interface TokenActivacionGenerado {
  token: string;
  tokenHash: string;
}

export function hashearTokenActivacion(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function generarTokenActivacion(): TokenActivacionGenerado {
  const token = crypto.randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashearTokenActivacion(token),
  };
}

export function calcularExpiracionInvitacion(ahora: Date = new Date()): Date {
  return new Date(ahora.getTime() + DURACION_INVITACION_HORAS * MS_POR_HORA);
}

export function construirEnlaceActivacion(baseUrl: string, token: string): string {
  const baseLimpia = baseUrl.trim().replace(/\/+$/, "");
  return `${baseLimpia}/activar?token=${encodeURIComponent(token)}`;
}
