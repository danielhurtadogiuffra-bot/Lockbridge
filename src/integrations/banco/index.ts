import { ApiBancariaBbva } from "./api-bbva";
import { ApiBancariaInterbank } from "./api-interbank";
import { ApiBancariaSimulada } from "./api-simulada";
import { type ApiBancaria, resolverProveedorApiBancaria } from "./api-types";
import { FormatoInterbankCsv } from "./interbank-csv";
import type { FormatoPagosMasivos } from "./types";

export { ApiBancariaBbva, type OpcionesApiBancariaBbva } from "./api-bbva";
export { ApiBancariaInterbank, type OpcionesApiBancariaInterbank } from "./api-interbank";
export { ApiBancariaSimulada } from "./api-simulada";
export {
  type ApiBancaria,
  type CodigoProveedorApiBancaria,
  type ConfigFondosApiBancaria,
  ErrorApiBancaria,
  type EstadoCorridaBanco,
  type EstadoInstruccionBanco,
  type EstadoInstruccionConsultada,
  esFondoActivoApiBancaria,
  type InstruccionPagoApi,
  obtenerFondosActivosApiBancaria,
  resolverProveedorApiBancaria,
  type ResultadoConsultaEstadoApi,
  type ResultadoEnvioCorridaApi,
  type ResultadoInstruccionEnvio,
  type SolicitudEnvioCorridaApi,
} from "./api-types";
export {
  calcularClaveDeduplicacionMovimiento,
  ErrorLectorExtracto,
  FORMATO_EXTRACTO_INTERBANK,
  leerExtractoInterbank,
  MAX_FILAS_EXTRACTO,
  MAX_TAMANO_EXTRACTO_BYTES,
  normalizarReferenciaDeduplicacion,
  parsearFilasCsv,
  parsearMontoExtracto,
  type EntradaLecturaExtracto,
  type ErrorFilaExtracto,
  type FormatoArchivoExtracto,
  type MovimientoExtractoLeido,
  type ResultadoLecturaExtracto,
} from "./extracto-interbank";
export {
  CODIGO_FORMATO_INTERBANK_CSV,
  COLUMNAS_INTERBANK_CSV,
  FormatoInterbankCsv,
  neutralizarYEscaparCeldaCsv,
} from "./interbank-csv";
export {
  type ArchivoPagosMasivosGenerado,
  ErrorFormatoPagosMasivos,
  type FormatoPagosMasivos,
  type InstruccionPagoMasivo,
  type LotePagosMasivos,
  type MonedaBanco,
  type TipoCuentaBanco,
  type TipoDocumentoBanco,
} from "./types";
export {
  calcularFirmaWebhookBanco,
  HEADER_WEBHOOK_FIRMA,
  HEADER_WEBHOOK_TIMESTAMP,
  leerCuerpoConLimite,
  MAX_TAMANO_WEBHOOK_BANCO_BYTES,
  type PayloadWebhookBanco,
  type ResultadoLecturaCuerpo,
  type ResultadoValidacionPayloadWebhook,
  type ResultadoVerificacionFirmaWebhook,
  validarPayloadWebhookBanco,
  VENTANA_ANTI_REPLAY_SEGUNDOS,
  verificarFirmaWebhookBanco,
} from "./webhook";

export function obtenerFormatoPagosMasivosPorDefecto(): FormatoPagosMasivos {
  return new FormatoInterbankCsv();
}

/**
 * Obtiene el adaptador `ApiBancaria` según `BANCO_API_PROVEEDOR`.
 * Por defecto devuelve `ApiBancariaSimulada` (sin llamadas externas).
 */
export function obtenerApiBancaria(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ApiBancaria {
  const proveedor = resolverProveedorApiBancaria(env);
  if (proveedor === "bbva") {
    return new ApiBancariaBbva(undefined, env);
  }
  if (proveedor === "interbank") {
    return new ApiBancariaInterbank(undefined, env);
  }
  return new ApiBancariaSimulada();
}
