import type { MensajeCorreo, ProveedorCorreo, ResultadoEnvioCorreo } from "./types";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export interface OpcionesProveedorResend {
  apiKey: string;
  remitentePorDefecto: string;
  fetchImpl?: typeof fetch;
  endpoint?: string;
}

function sanitizarMensajeError(detalle: string, apiKey: string): string {
  const sinClave = apiKey ? detalle.replaceAll(apiKey, "[protegido]") : detalle;
  return sinClave.slice(0, 300).trim() || "Error al comunicarse con el proveedor de correo.";
}

/**
 * Implementación del adaptador `ProveedorCorreo` para Resend usando `fetch` nativo,
 * sin dependencias externas. Nunca escribe ni expone `RESEND_API_KEY` en errores o registros.
 */
export class ProveedorCorreoResend implements ProveedorCorreo {
  readonly tipo = "RESEND" as const;
  private readonly apiKey: string;
  private readonly remitentePorDefecto: string;
  private readonly fetchImpl: typeof fetch;
  private readonly endpoint: string;

  constructor(opciones: OpcionesProveedorResend) {
    this.apiKey = opciones.apiKey.trim();
    this.remitentePorDefecto = opciones.remitentePorDefecto.trim();
    this.fetchImpl = opciones.fetchImpl ?? fetch;
    this.endpoint = opciones.endpoint ?? RESEND_ENDPOINT;
  }

  async enviar(mensaje: MensajeCorreo): Promise<ResultadoEnvioCorreo> {
    if (!this.apiKey) {
      return {
        ok: false,
        proveedor: this.tipo,
        error: "No se configuró RESEND_API_KEY para enviar correos con Resend.",
      };
    }

    const remitente = mensaje.remitente?.trim() || this.remitentePorDefecto;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
    if (mensaje.idempotencia) {
      headers["Idempotency-Key"] = mensaje.idempotencia;
    }

    const payload: Record<string, unknown> = {
      from: remitente,
      to: [mensaje.para],
      subject: mensaje.asunto,
      html: mensaje.html,
      text: mensaje.texto,
    };
    if (mensaje.etiqueta) {
      payload.tags = [{ name: "plantilla", value: mensaje.etiqueta }];
    }

    try {
      const respuesta = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const textoCuerpo = await respuesta.text();
      if (!respuesta.ok) {
        let mensajeApi = `HTTP ${respuesta.status}`;
        try {
          const parsed = JSON.parse(textoCuerpo) as { message?: unknown; name?: unknown };
          if (typeof parsed.message === "string" && parsed.message.trim()) {
            mensajeApi = parsed.message;
          } else if (typeof parsed.name === "string" && parsed.name.trim()) {
            mensajeApi = parsed.name;
          }
        } catch {
          // Mantiene el código HTTP sin filtrar contenido crudo inesperado.
        }
        return {
          ok: false,
          proveedor: this.tipo,
          error: sanitizarMensajeError(mensajeApi, this.apiKey),
        };
      }

      let mensajeId: string | null = null;
      try {
        const parsed = JSON.parse(textoCuerpo) as { id?: unknown };
        if (typeof parsed.id === "string" && parsed.id.trim()) {
          mensajeId = parsed.id.trim();
        }
      } catch {
        mensajeId = null;
      }

      return {
        ok: true,
        proveedor: this.tipo,
        mensajeId,
      };
    } catch (error) {
      const detalle =
        error instanceof Error ? error.message : "Fallo de red al conectar con Resend.";
      return {
        ok: false,
        proveedor: this.tipo,
        error: sanitizarMensajeError(detalle, this.apiKey),
      };
    }
  }
}
