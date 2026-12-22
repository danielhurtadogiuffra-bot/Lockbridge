import type {
  ApiBancaria,
  ResultadoConsultaEstadoApi,
  ResultadoEnvioCorridaApi,
  SolicitudEnvioCorridaApi,
} from "./api-types";

export interface OpcionesApiBancariaInterbank {
  baseUrl?: string;
  clientId?: string;
  clientSecret?: string;
  subscriptionKey?: string;
}

/**
 * Esqueleto de integración para Interbank Empresas (API de Dispersión / Pagos Masivos).
 *
 * TODO (pendiente de elección de banco, contrato y credenciales):
 * - Confirmar endpoint y contrato oficial de Interbank para dispersión de pagos.
 * - Implementar autenticación OAuth 2.0 y encabezado de suscripción (`INTERBANK_API_SUBSCRIPTION_KEY`).
 * - Definir URLs de sandbox y producción mediante `INTERBANK_API_BASE_URL`.
 * - Mapear monedas (`PEN`/`USD`), tipos de cuenta (corriente, ahorros, CCI), tipo de documento y cabecera/detalle.
 * - Enviar `claveIdempotencia` de corrida e ítem para evitar pagos duplicados en reintentos.
 * - Confirmar contrato de consulta de estado y firma del webhook de confirmaciones.
 * - Sanitizar siempre errores HTTP para no registrar secretos ni números de cuenta completos.
 */
export class ApiBancariaInterbank implements ApiBancaria {
  readonly proveedor = "interbank" as const;
  private readonly baseUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly subscriptionKey: string;

  constructor(
    opciones?: OpcionesApiBancariaInterbank,
    env: Readonly<Record<string, string | undefined>> = process.env,
  ) {
    this.baseUrl = (opciones?.baseUrl ?? env.INTERBANK_API_BASE_URL ?? "").trim();
    this.clientId = (opciones?.clientId ?? env.INTERBANK_API_CLIENT_ID ?? "").trim();
    this.clientSecret = (opciones?.clientSecret ?? env.INTERBANK_API_CLIENT_SECRET ?? "").trim();
    this.subscriptionKey = (
      opciones?.subscriptionKey ??
      env.INTERBANK_API_SUBSCRIPTION_KEY ??
      ""
    ).trim();
  }

  private estaConfigurado(): boolean {
    return Boolean(this.baseUrl && this.clientId && this.clientSecret && this.subscriptionKey);
  }

  async enviarCorrida(solicitud: SolicitudEnvioCorridaApi): Promise<ResultadoEnvioCorridaApi> {
    void solicitud;
    if (!this.estaConfigurado()) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "PROVEEDOR_NO_CONFIGURADO",
        error:
          "La API bancaria de Interbank aún no está configurada. Define sus credenciales en variables de entorno.",
        reintentable: false,
      };
    }

    // TODO: Implementar llamada HTTP firmada a Interbank Dispersión / Pagos Masivos con idempotencia.
    return {
      ok: false,
      proveedor: this.proveedor,
      codigoError: "INTEGRACION_PENDIENTE",
      error:
        "El adaptador de Interbank está pendiente de completar con la especificación oficial del banco.",
      reintentable: false,
    };
  }

  async consultarEstado(params: {
    corridaId: string;
    idLoteBanco: string;
  }): Promise<ResultadoConsultaEstadoApi> {
    void params;
    if (!this.estaConfigurado()) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "PROVEEDOR_NO_CONFIGURADO",
        error:
          "La API bancaria de Interbank aún no está configurada. Define sus credenciales en variables de entorno.",
      };
    }

    // TODO: Implementar consulta de estado del lote contra Interbank Dispersión / Pagos Masivos.
    return {
      ok: false,
      proveedor: this.proveedor,
      codigoError: "INTEGRACION_PENDIENTE",
      error:
        "La consulta de estado en Interbank está pendiente de completar con la especificación oficial del banco.",
    };
  }
}
