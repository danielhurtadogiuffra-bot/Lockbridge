import { FormatoInterbankCsv } from "./interbank-csv";
import type { FormatoPagosMasivos } from "./types";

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

export function obtenerFormatoPagosMasivosPorDefecto(): FormatoPagosMasivos {
  return new FormatoInterbankCsv();
}
