import {
  ErrorProveedorFirma,
  type EntradaSobreFirma,
  type ProveedorFirma,
  type ResultadoSobreFirma,
} from "./types";

/**
 * Esqueleto de integración para Ecert (proveedor en evaluación).
 *
 * TODO (evaluación técnica y legal):
 * - Confirmar endpoint, certificados y variables de entorno requeridas:
 *   ECERT_API_URL, ECERT_API_KEY, ECERT_WEBHOOK_SECRET.
 * - Implementar emisión del sobre de firma para contrato de suscripción, DJ de partícipe
 *   y constancia de reglamento.
 * - Procesar notificación de firma completada, validar sello de tiempo y hash SHA-256.
 * - Validar que nunca se guarden credenciales en código ni en .env versionado.
 */
export class ProveedorFirmaEcert implements ProveedorFirma {
  readonly tipo = "ECERT" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  private exigirConfiguracion(): void {
    const tieneConfig = Boolean(this.env.ECERT_API_URL?.trim() && this.env.ECERT_API_KEY?.trim());
    throw new ErrorProveedorFirma(
      tieneConfig
        ? "La integración con Ecert aún no está implementada en esta fase. Usa FIRMA_PROVEEDOR=simulado."
        : "Faltan credenciales de entorno para Ecert (ECERT_API_URL y ECERT_API_KEY). Usa FIRMA_PROVEEDOR=simulado.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }

  async generarSobreFirma(_entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    void _entrada;
    this.exigirConfiguracion();
    throw new ErrorProveedorFirma(
      "Proveedor Ecert no disponible.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }

  async iniciarYConfirmarFirma(_entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    void _entrada;
    this.exigirConfiguracion();
    throw new ErrorProveedorFirma(
      "Proveedor Ecert no disponible.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
