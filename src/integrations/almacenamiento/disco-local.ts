import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  type AlmacenamientoArchivos,
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
  type ResultadoGuardadoArchivo,
} from "./types";

const PATRON_UNIDAD_WINDOWS = /^[a-zA-Z]:/;
const PATRON_CARACTER_CONTROL = /[\x00-\x1f\x7f]/;

export function resolverDirectorioLocalPorDefecto(): string {
  return process.env.STORAGE_LOCAL_DIR?.trim() || path.join(os.tmpdir(), "lockbridge-storage");
}

function normalizarYValidarClave(clave: string): string {
  if (typeof clave !== "string" || clave.trim().length === 0) {
    throw new ErrorClaveAlmacenamientoInvalida("La clave del archivo es obligatoria.");
  }

  if (PATRON_CARACTER_CONTROL.test(clave)) {
    throw new ErrorClaveAlmacenamientoInvalida(
      "La clave del archivo contiene caracteres de control no permitidos.",
    );
  }

  if (clave.includes("\\")) {
    throw new ErrorClaveAlmacenamientoInvalida(
      "La clave del archivo no puede contener barras invertidas.",
    );
  }

  if (clave.startsWith("/") || PATRON_UNIDAD_WINDOWS.test(clave)) {
    throw new ErrorClaveAlmacenamientoInvalida("La clave del archivo debe ser una ruta relativa.");
  }

  const segmentos = clave.split("/");
  for (const segmento of segmentos) {
    if (segmento.length === 0 || segmento === "." || segmento === "..") {
      throw new ErrorClaveAlmacenamientoInvalida(
        "La clave del archivo contiene segmentos de ruta no válidos.",
      );
    }
  }

  return segmentos.join("/");
}

function esDentroDeRaiz(raiz: string, destino: string): boolean {
  const relativo = path.relative(raiz, destino);
  return relativo.length > 0 && !relativo.startsWith("..") && !path.isAbsolute(relativo);
}

function esErrorNoEncontrado(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

export class AlmacenamientoDiscoLocal implements AlmacenamientoArchivos {
  private readonly raiz: string;

  constructor(directorioRaiz?: string) {
    const origen = directorioRaiz?.trim() || resolverDirectorioLocalPorDefecto();
    this.raiz = path.resolve(/*turbopackIgnore: true*/ origen);
  }

  obtenerDirectorioRaiz(): string {
    return this.raiz;
  }

  private resolverRutaSegura(clave: string): { claveNormalizada: string; rutaDestino: string } {
    const claveNormalizada = normalizarYValidarClave(clave);
    const rutaDestino = path.resolve(this.raiz, ...claveNormalizada.split("/"));

    if (!esDentroDeRaiz(this.raiz, rutaDestino)) {
      throw new ErrorClaveAlmacenamientoInvalida(
        "La ruta resuelta del archivo sale del directorio de almacenamiento autorizado.",
      );
    }

    return { claveNormalizada, rutaDestino };
  }

  private async verificarSinEscapeSymlink(rutaDestino: string): Promise<void> {
    const raizReal = await fs.realpath(this.raiz);
    const directorioReal = await fs.realpath(path.dirname(rutaDestino));
    const destinoReal = path.resolve(directorioReal, path.basename(rutaDestino));

    if (!esDentroDeRaiz(raizReal, destinoReal)) {
      throw new ErrorClaveAlmacenamientoInvalida(
        "La ruta física del archivo sale del directorio de almacenamiento autorizado.",
      );
    }

    try {
      const statDestino = await fs.lstat(rutaDestino);
      if (statDestino.isSymbolicLink()) {
        const archivoReal = await fs.realpath(rutaDestino);
        if (!esDentroDeRaiz(raizReal, archivoReal)) {
          throw new ErrorClaveAlmacenamientoInvalida(
            "El archivo apunta fuera del directorio de almacenamiento autorizado.",
          );
        }
      }
    } catch (error) {
      if (!esErrorNoEncontrado(error)) {
        throw error;
      }
    }
  }

  async guardar(
    clave: string,
    contenido: Buffer | Uint8Array,
    contentType: string,
  ): Promise<ResultadoGuardadoArchivo> {
    const { claveNormalizada, rutaDestino } = this.resolverRutaSegura(clave);
    const buffer = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido);

    await fs.mkdir(this.raiz, { recursive: true });
    await fs.mkdir(path.dirname(rutaDestino), { recursive: true });
    await this.verificarSinEscapeSymlink(rutaDestino);
    await fs.writeFile(rutaDestino, buffer);

    return {
      clave: claveNormalizada,
      contentType,
      tamanoBytes: buffer.byteLength,
    };
  }

  async leer(clave: string): Promise<Buffer> {
    const { claveNormalizada, rutaDestino } = this.resolverRutaSegura(clave);

    try {
      await this.verificarSinEscapeSymlink(rutaDestino);
      return await fs.readFile(rutaDestino);
    } catch (error) {
      if (esErrorNoEncontrado(error)) {
        throw new ErrorArchivoNoEncontrado(claveNormalizada);
      }
      throw error;
    }
  }

  async existe(clave: string): Promise<boolean> {
    const { rutaDestino } = this.resolverRutaSegura(clave);

    try {
      await this.verificarSinEscapeSymlink(rutaDestino);
      const stat = await fs.stat(rutaDestino);
      return stat.isFile();
    } catch (error) {
      if (esErrorNoEncontrado(error)) {
        return false;
      }
      throw error;
    }
  }
}
