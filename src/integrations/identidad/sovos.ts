import {
  type EntradaVerificacionIdentidad,
  ErrorProveedorIdentidad,
  type ProveedorIdentidad,
  type ResultadoVerificacionIdentidad,
} from "./types";

/**
 * Esqueleto de integración para Sovos (evaluación comercial pendiente).
 *
 * TODO: Cuando se confirme la contratación de Sovos:
 * 1. Configurar SOVOS_API_KEY y SOVOS_BASE_URL en variables de entorno del servidor.
 * 2. Implementar el contraste de documento, prueba de vida y validación de vigencia.
 * 3. Mapear el resultado oficial a ResultadoVerificacionIdentidad con Prisma.Decimal.
 */
export class ProveedorIdentidadSovos implements ProveedorIdentidad {
  readonly tipo = "SOVOS" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  async verificarIdentidad(
    _entrada: EntradaVerificacionIdentidad,
  ): Promise<ResultadoVerificacionIdentidad> {
    void _entrada;
    const tieneCredenciales = Boolean(
      this.env.SOVOS_API_KEY?.trim() && this.env.SOVOS_BASE_URL?.trim(),
    );
    throw new ErrorProveedorIdentidad(
      tieneCredenciales
        ? "La integración operativa con Sovos está pendiente de implementación."
        : "Sovos requiere configurar SOVOS_API_KEY y SOVOS_BASE_URL en el servidor.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
