import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TipoDocumentoSuscripcion } from "../../integrations/firma";
import { AlmacenamientoDiscoLocal } from "../../integrations/almacenamiento/disco-local";
import { ErrorSuscripcion, validarClaveRutaSuscripcion } from "../../lib/suscripcion";

export interface AlmacenamientoDocumentosSuscripcion {
  guardar(
    clave: string,
    contenido: Buffer,
    contentType: string,
  ): Promise<{ clave: string; tamanoBytes: number }>;
  leer(clave: string): Promise<Buffer>;
  eliminar(clave: string): Promise<void>;
}

/**
 * Resuelve la raíz de almacenamiento privado para documentos firmados de suscripción.
 * Prioriza STORAGE_LOCAL_DIR (consistente con AlmacenamientoDiscoLocal) y prohíbe
 * ubicar los archivos bajo public/ para impedir exposición HTTP estática.
 */
export function resolverDirectorioSuscripciones(
  env: Readonly<Record<string, string | undefined>> = process.env,
  cwd: string = process.cwd(),
): string {
  const configurado = env.STORAGE_LOCAL_DIR?.trim() || path.join(os.tmpdir(), "lockbridge-storage");
  const resuelto = path.resolve(/*turbopackIgnore: true*/ configurado);
  const carpetaPublic = path.resolve(cwd, "public");
  const relativoAPublic = path.relative(carpetaPublic, resuelto);

  if (
    relativoAPublic === "" ||
    (!relativoAPublic.startsWith("..") && !path.isAbsolute(relativoAPublic))
  ) {
    throw new ErrorSuscripcion(
      "El almacenamiento privado de suscripciones no puede ubicarse dentro de public/.",
      "CONFIGURACION_ALMACENAMIENTO",
      500,
    );
  }

  return resuelto;
}

export function crearAlmacenamientoSuscripciones(
  directorioBase?: string,
): AlmacenamientoDocumentosSuscripcion {
  const raiz = directorioBase?.trim()
    ? path.resolve(/*turbopackIgnore: true*/ directorioBase)
    : resolverDirectorioSuscripciones();
  const disco = new AlmacenamientoDiscoLocal(raiz);

  return {
    async guardar(clave, contenido, contentType) {
      const claveSegura = validarClaveRutaSuscripcion(clave);
      const resultado = await disco.guardar(claveSegura, contenido, contentType);
      return { clave: resultado.clave, tamanoBytes: resultado.tamanoBytes };
    },
    async leer(clave) {
      const claveSegura = validarClaveRutaSuscripcion(clave);
      return disco.leer(claveSegura);
    },
    async eliminar(clave) {
      const claveSegura = validarClaveRutaSuscripcion(clave);
      const rutaDestino = path.resolve(disco.obtenerDirectorioRaiz(), ...claveSegura.split("/"));
      const relativo = path.relative(disco.obtenerDirectorioRaiz(), rutaDestino);
      if (relativo.length === 0 || relativo.startsWith("..") || path.isAbsolute(relativo)) {
        return;
      }
      try {
        await fs.unlink(rutaDestino);
      } catch {
        // Ignorar errores de limpieza en rollback
      }
    },
  };
}

export function calcularHashSha256Suscripcion(contenido: Buffer): string {
  return crypto.createHash("sha256").update(contenido).digest("hex");
}

export function construirClaveDocumentoSuscripcion(params: {
  solicitudId: string;
  tipo: TipoDocumentoSuscripcion;
  sufijoUnico: string;
}): string {
  const solLimpio = params.solicitudId.replace(/[^a-zA-Z0-9_-]/g, "");
  const sufijoLimpio = params.sufijoUnico.replace(/[^a-zA-Z0-9_-]/g, "");
  const tipoLimpio = params.tipo.toLowerCase();
  return validarClaveRutaSuscripcion(
    `suscripciones/${solLimpio}/${tipoLimpio}-${sufijoLimpio}.pdf`,
  );
}
