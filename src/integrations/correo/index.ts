import { ProveedorCorreoResend } from "./resend";
import { ProveedorCorreoSimulado } from "./simulado";
import type { ProveedorCorreo, TipoProveedorCorreo } from "./types";

export type {
  MensajeCorreo,
  ProveedorCorreo,
  ResultadoEnvioCorreo,
  TipoProveedorCorreo,
} from "./types";
export { ProveedorCorreoResend, type OpcionesProveedorResend } from "./resend";
export { ProveedorCorreoSimulado } from "./simulado";

const REMITENTE_POR_DEFECTO = "Lockbridge Capital <notificaciones@lockbridge.pe>";

export function esEntornoDePruebas(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "test" || Boolean(env.VITEST);
}

export function resolverRemitenteCorreo(env: NodeJS.ProcessEnv = process.env): string {
  return env.CORREO_REMITENTE?.trim() || REMITENTE_POR_DEFECTO;
}

export function esResendConfigurado(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    env.CORREO_PROVEEDOR?.trim().toLowerCase() === "resend" && Boolean(env.RESEND_API_KEY?.trim())
  );
}

export function resolverTipoProveedorActivo(
  env: NodeJS.ProcessEnv = process.env,
): TipoProveedorCorreo {
  if (esEntornoDePruebas(env)) {
    return "SIMULADO";
  }
  return esResendConfigurado(env) ? "RESEND" : "SIMULADO";
}

export function obtenerProveedorCorreo(env: NodeJS.ProcessEnv = process.env): ProveedorCorreo {
  if (resolverTipoProveedorActivo(env) === "RESEND") {
    return new ProveedorCorreoResend({
      apiKey: env.RESEND_API_KEY?.trim() ?? "",
      remitentePorDefecto: resolverRemitenteCorreo(env),
    });
  }
  return new ProveedorCorreoSimulado();
}
