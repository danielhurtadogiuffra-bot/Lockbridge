export type TipoProveedorCorreo = "SIMULADO" | "RESEND";

export interface MensajeCorreo {
  para: string;
  asunto: string;
  html: string;
  texto: string;
  remitente?: string;
  etiqueta?: string;
  idempotencia?: string;
}

export type ResultadoEnvioCorreo =
  | {
      ok: true;
      proveedor: TipoProveedorCorreo;
      mensajeId: string | null;
    }
  | {
      ok: false;
      proveedor: TipoProveedorCorreo;
      error: string;
    };

export interface ProveedorCorreo {
  readonly tipo: TipoProveedorCorreo;
  enviar(mensaje: MensajeCorreo): Promise<ResultadoEnvioCorreo>;
}
