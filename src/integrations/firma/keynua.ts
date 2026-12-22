import {
  ErrorProveedorFirma,
  type EntradaSobreFirma,
  type ProveedorFirma,
  type ResultadoSobreFirma,
} from "./types";

/**
 * Esqueleto de integración para Keynua (proveedor en evaluación).
 *
 * TODO (evaluación técnica y legal):
 * - Confirmar endpoint REST y esquema de autenticación por variables de entorno:
 *   KEYNUA_API_URL, KEYNUA_API_KEY, KEYNUA_WEBHOOK_SECRET.
 * - Implementar creación de contrato/sobre con los 3 PDFs de suscripción y firmante.
 * - Configurar webhook firmado para recibir la confirmación de firma y descargar el
 *   paquete certificado con evidencias antes de persistirlo en STORAGE_LOCAL_DIR/suscripciones/.
 * - Validar que nunca se guarden credenciales en código ni en .env versionado.
 */
export class ProveedorFirmaKeynua implements ProveedorFirma {
  readonly tipo = "KEYNUA" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  private exigirConfiguracion(): void {
    const tieneConfig = Boolean(this.env.KEYNUA_API_URL?.trim() && this.env.KEYNUA_API_KEY?.trim());
    throw new ErrorProveedorFirma(
      tieneConfig
        ? "La integración con Keynua aún no está implementada en esta fase. Usa FIRMA_PROVEEDOR=simulado."
        : "Faltan credenciales de entorno para Keynua (KEYNUA_API_URL y KEYNUA_API_KEY). Usa FIRMA_PROVEEDOR=simulado.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }

  async generarSobreFirma(_entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    void _entrada;
    this.exigirConfiguracion();
    throw new ErrorProveedorFirma(
      "Proveedor Keynua no disponible.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }

  async iniciarYConfirmarFirma(_entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    void _entrada;
    this.exigirConfiguracion();
    throw new ErrorProveedorFirma(
      "Proveedor Keynua no disponible.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
