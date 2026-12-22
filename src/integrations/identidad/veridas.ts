import {
  type EntradaVerificacionIdentidad,
  ErrorProveedorIdentidad,
  type ProveedorIdentidad,
  type ResultadoVerificacionIdentidad,
} from "./types";

/**
 * Esqueleto de integración para Veridas (evaluación comercial pendiente).
 *
 * TODO: Cuando se confirme la contratación de Veridas:
 * 1. Configurar VERIDAS_API_KEY y VERIDAS_BASE_URL en variables de entorno del servidor.
 * 2. Implementar validación documental, biometría facial con prueba de vida y contraste RENIEC.
 * 3. Mapear el puntaje a Prisma.Decimal y guardar solo detalle interno no biométrico.
 */
export class ProveedorIdentidadVeridas implements ProveedorIdentidad {
  readonly tipo = "VERIDAS" as const;

  constructor(private readonly env: Readonly<Record<string, string | undefined>> = process.env) {}

  async verificarIdentidad(
    _entrada: EntradaVerificacionIdentidad,
  ): Promise<ResultadoVerificacionIdentidad> {
    void _entrada;
    const tieneCredenciales = Boolean(
      this.env.VERIDAS_API_KEY?.trim() && this.env.VERIDAS_BASE_URL?.trim(),
    );
    throw new ErrorProveedorIdentidad(
      tieneCredenciales
        ? "La integración operativa con Veridas está pendiente de implementación."
        : "Veridas requiere configurar VERIDAS_API_KEY y VERIDAS_BASE_URL en el servidor.",
      this.tipo,
      "PROVEEDOR_NO_CONFIGURADO",
    );
  }
}
