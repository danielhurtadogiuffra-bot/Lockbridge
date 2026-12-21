import crypto from "node:crypto";
import type { MensajeCorreo, ProveedorCorreo, ResultadoEnvioCorreo } from "./types";

/**
 * Proveedor simulado para desarrollo local y pruebas automatizadas.
 * No realiza llamadas de red; el servicio persiste el envío en `EnvioCorreo`
 * para mostrarlo y previsualizarlo desde Backoffice.
 */
export class ProveedorCorreoSimulado implements ProveedorCorreo {
  readonly tipo = "SIMULADO" as const;

  async enviar(_mensaje: MensajeCorreo): Promise<ResultadoEnvioCorreo> {
    void _mensaje;
    return {
      ok: true,
      proveedor: this.tipo,
      mensajeId: `sim-${crypto.randomUUID()}`,
    };
  }
}
