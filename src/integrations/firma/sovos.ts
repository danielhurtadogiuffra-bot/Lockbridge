import {
  ErrorProveedorFirma,
  type EntradaSobreFirma,
  type ProveedorFirma,
  type ResultadoSobreFirma,
} from "./types";

/**
 * Esqueleto de integración para Sovos (proveedor en evaluación).
 *
 * TODO (evaluación técnica y legal):
 * - Confirmar credenciales y ambiente por variables de entorno:
 *   SOVOS_API_URL, SOVOS_API_KEY, SOVOS_WEBHOOK_SECRET.
 * - Implementar carga de documentos PDF, flujo de firma electrónica avanzada/OTP y
 *   verificación del certificado emitido.
 * - Descargar los PDFs firmados y verificar hash SHA-256 antes de almacenarlos en privado.
 * - Validar que nunca se guarden credenciales en código ni en .env versionado.
 */
export class ProveedorFirmaSovos implements ProveedorFirma {
  readonly tipo = "SOVOS" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  private exigirConfiguracion(): void {
    const tieneConfig = Boolean(this.env.SOVOS_API_URL?.trim() && this.env.SOVOS_API_KEY?.trim());
    throw new ErrorProveedorFirma(
      tieneConfig
        ? "La integración con Sovos aún no está implementada en esta fase. Usa FIRMA_PROVEEDOR=simulado."
        : "Faltan credenciales de entorno para Sovos (SOVOS_API_URL y SOVOS_API_KEY). Usa FIRMA_PROVEEDOR=simulado.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }

  async generarSobreFirma(_entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    void _entrada;
    this.exigirConfiguracion();
    throw new ErrorProveedorFirma(
      "Proveedor Sovos no disponible.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }

  async iniciarYConfirmarFirma(_entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    void _entrada;
    this.exigirConfiguracion();
    throw new ErrorProveedorFirma(
      "Proveedor Sovos no disponible.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
