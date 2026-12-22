import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { AlmacenamientoDiscoLocal } from "../../integrations/almacenamiento/disco-local";
import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento/types";
import {
  ErrorCumplimiento,
  obtenerExtensionSeguraPorMime,
  validarClaveRutaEvidencia,
} from "../../lib/cumplimiento";

/**
 * Resuelve el directorio privado de almacenamiento para evidencias de identidad.
 * Prioriza DOCUMENTOS_STORAGE_DIR (y luego STORAGE_LOCAL_DIR) y garantiza que
 * nunca apunte dentro de public/ para impedir exposición HTTP estática.
 *
 * NOTA DE SEGURIDAD (producción): el volumen persistente o bucket privado que
 * respalde este directorio debe contar con cifrado en reposo (por ejemplo
 * AES-256 / SSE o cifrado de disco administrado) y permisos de acceso mínimos.
 */
export function resolverDirectorioEvidencias(
  env: Readonly<Record<string, string | undefined>> = process.env,
  cwd: string = process.cwd(),
): string {
  const configurado =
    env.DOCUMENTOS_STORAGE_DIR?.trim() ||
    env.STORAGE_LOCAL_DIR?.trim() ||
    path.join(os.tmpdir(), "lockbridge-storage");

  const resuelto = path.resolve(/*turbopackIgnore: true*/ configurado);
  const carpetaPublic = path.resolve(cwd, "public");
  const relativoAPublic = path.relative(carpetaPublic, resuelto);

  if (
    relativoAPublic === "" ||
    (!relativoAPublic.startsWith("..") && !path.isAbsolute(relativoAPublic))
  ) {
    throw new ErrorCumplimiento(
      "El almacenamiento privado de evidencias no puede ubicarse dentro de public/.",
      "CONFIGURACION_ALMACENAMIENTO",
      500,
    );
  }

  return resuelto;
}

export function obtenerAlmacenamientoEvidencias(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AlmacenamientoArchivos {
  return new AlmacenamientoDiscoLocal(resolverDirectorioEvidencias(env));
}

export function calcularHashSha256(contenido: Buffer): string {
  return crypto.createHash("sha256").update(contenido).digest("hex");
}

export function construirClaveEvidencia(params: {
  verificacionId: string;
  tipo: "DNI_ANVERSO" | "DNI_REVERSO" | "SELFIE_PRUEBA_VIDA";
  mimeType: string;
  sufijoUnico: string;
}): string {
  const ext = obtenerExtensionSeguraPorMime(params.mimeType);
  const verifLimpio = params.verificacionId.replace(/[^a-zA-Z0-9_-]/g, "");
  const sufijoLimpio = params.sufijoUnico.replace(/[^a-zA-Z0-9_-]/g, "");
  const tipoLimpio = params.tipo.toLowerCase();
  return validarClaveRutaEvidencia(`identidad/${verifLimpio}/${tipoLimpio}-${sufijoLimpio}.${ext}`);
}
