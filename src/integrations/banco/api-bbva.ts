import type {
  ApiBancaria,
  ResultadoConsultaEstadoApi,
  ResultadoEnvioCorridaApi,
  SolicitudEnvioCorridaApi,
} from "./api-types";

export interface OpcionesApiBancariaBbva {
  baseUrl?: string;
  clientId?: string;
  clientSecret?: string;
  convenioCodigo?: string;
}

/**
 * Esqueleto de integración para BBVA Perú (API Pay / Dispersión de pagos).
 *
 * TODO (pendiente de elección de banco, contrato y credenciales):
 * - Confirmar producto contratado (BBVA API Pay o Dispersión de pagos masivos).
 * - Implementar autenticación OAuth 2.0 / mTLS según guía técnica oficial de BBVA.
 * - Definir URLs de sandbox y producción mediante `BBVA_API_BASE_URL`.
 * - Mapear monedas (`PEN`/`USD`), tipos de cuenta (corriente, ahorros, CCI) y tipos de documento.
 * - Enviar `claveIdempotencia` de corrida e ítem en el encabezado o campo de control que exija BBVA.
 * - Mapear códigos de estado y confirmar el formato de firma del webhook de confirmaciones.
 * - Sanitizar siempre errores HTTP para no registrar secretos ni números de cuenta completos.
 */
export class ApiBancariaBbva implements ApiBancaria {
  readonly proveedor = "bbva" as const;
  private readonly baseUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly convenioCodigo: string;

  constructor(
    opciones?: OpcionesApiBancariaBbva,
    env: Readonly<Record<string, string | undefined>> = process.env,
  ) {
    this.baseUrl = (opciones?.baseUrl ?? env.BBVA_API_BASE_URL ?? "").trim();
    this.clientId = (opciones?.clientId ?? env.BBVA_API_CLIENT_ID ?? "").trim();
    this.clientSecret = (opciones?.clientSecret ?? env.BBVA_API_CLIENT_SECRET ?? "").trim();
    this.convenioCodigo = (opciones?.convenioCodigo ?? env.BBVA_API_CONVENIO_CODIGO ?? "").trim();
  }

  private estaConfigurado(): boolean {
    return Boolean(this.baseUrl && this.clientId && this.clientSecret && this.convenioCodigo);
  }

  async enviarCorrida(solicitud: SolicitudEnvioCorridaApi): Promise<ResultadoEnvioCorridaApi> {
    void solicitud;
    if (!this.estaConfigurado()) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "PROVEEDOR_NO_CONFIGURADO",
        error:
          "La API bancaria de BBVA aún no está configurada. Define sus credenciales en variables de entorno.",
        reintentable: false,
      };
    }

    // TODO: Implementar llamada HTTP firmada a BBVA API Pay / Dispersión con idempotencia.
    return {
      ok: false,
      proveedor: this.proveedor,
      codigoError: "INTEGRACION_PENDIENTE",
      error:
        "El adaptador de BBVA está pendiente de completar con la especificación oficial del banco.",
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
          "La API bancaria de BBVA aún no está configurada. Define sus credenciales en variables de entorno.",
      };
    }

    // TODO: Implementar consulta de estado del lote contra BBVA API Pay / Dispersión.
    return {
      ok: false,
      proveedor: this.proveedor,
      codigoError: "INTEGRACION_PENDIENTE",
      error:
        "La consulta de estado en BBVA está pendiente de completar con la especificación oficial del banco.",
    };
  }
}
