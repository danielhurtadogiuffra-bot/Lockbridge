export interface ResultadoGuardadoArchivo {
  clave: string;
  contentType: string;
  tamanoBytes: number;
}

export interface AlmacenamientoArchivos {
  guardar(
    clave: string,
    contenido: Buffer | Uint8Array,
    contentType: string,
  ): Promise<ResultadoGuardadoArchivo>;
  leer(clave: string): Promise<Buffer>;
  existe(clave: string): Promise<boolean>;
}

export class ErrorClaveAlmacenamientoInvalida extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorClaveAlmacenamientoInvalida";
  }
}

export class ErrorArchivoNoEncontrado extends Error {
  constructor(clave: string) {
    super(`No se encontró el archivo solicitado: ${clave}.`);
    this.name = "ErrorArchivoNoEncontrado";
  }
}
