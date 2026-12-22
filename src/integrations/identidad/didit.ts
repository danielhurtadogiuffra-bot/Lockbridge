import {
  type EntradaVerificacionIdentidad,
  ErrorProveedorIdentidad,
  type ProveedorIdentidad,
  type ResultadoVerificacionIdentidad,
} from "./types";

/**
 * Esqueleto de integración para Didit (evaluación comercial pendiente).
 *
 * TODO: Cuando se confirme la contratación de Didit:
 * 1. Configurar DIDIT_API_KEY y DIDIT_BASE_URL en variables de entorno del servidor.
 * 2. Implementar la creación de sesión KYC, envío de documento/selfie y verificación de webhook.
 * 3. Mapear la respuesta oficial a ResultadoVerificacionIdentidad usando Prisma.Decimal.
 */
export class ProveedorIdentidadDidit implements ProveedorIdentidad {
  readonly tipo = "DIDIT" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  async verificarIdentidad(
    _entrada: EntradaVerificacionIdentidad,
  ): Promise<ResultadoVerificacionIdentidad> {
    void _entrada;
    const tieneCredenciales = Boolean(
      this.env.DIDIT_API_KEY?.trim() && this.env.DIDIT_BASE_URL?.trim(),
    );
    throw new ErrorProveedorIdentidad(
      tieneCredenciales
        ? "La integración operativa con Didit está pendiente de implementación."
        : "Didit requiere configurar DIDIT_API_KEY y DIDIT_BASE_URL en el servidor.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
