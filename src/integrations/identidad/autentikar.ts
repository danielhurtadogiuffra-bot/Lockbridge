import {
  type EntradaVerificacionIdentidad,
  ErrorProveedorIdentidad,
  type ProveedorIdentidad,
  type ResultadoVerificacionIdentidad,
} from "./types";

/**
 * Esqueleto de integración para Autentikar (evaluación comercial pendiente).
 *
 * TODO: Cuando se confirme la contratación de Autentikar:
 * 1. Configurar AUTENTIKAR_API_KEY y AUTENTIKAR_BASE_URL en variables de entorno del servidor.
 * 2. Implementar el flujo de captura documental, prueba de vida y verificación contra RENIEC.
 * 3. Mapear el puntaje de coincidencia a Prisma.Decimal sin registrar datos biométricos en logs.
 */
export class ProveedorIdentidadAutentikar implements ProveedorIdentidad {
  readonly tipo = "AUTENTIKAR" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  async verificarIdentidad(
    _entrada: EntradaVerificacionIdentidad,
  ): Promise<ResultadoVerificacionIdentidad> {
    void _entrada;
    const tieneCredenciales = Boolean(
      this.env.AUTENTIKAR_API_KEY?.trim() && this.env.AUTENTIKAR_BASE_URL?.trim(),
    );
    throw new ErrorProveedorIdentidad(
      tieneCredenciales
        ? "La integración operativa con Autentikar está pendiente de implementación."
        : "Autentikar requiere configurar AUTENTIKAR_API_KEY y AUTENTIKAR_BASE_URL en el servidor.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
