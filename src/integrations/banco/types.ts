import type { Prisma } from "@prisma/client";

export type MonedaBanco = "PEN" | "USD";
export type TipoCuentaBanco = "CORRIENTE" | "AHORROS" | "CCI";
export type TipoDocumentoBanco = "DNI" | "RUC" | "OTRO";

export interface InstruccionPagoMasivo {
  abonoId: string;
  beneficiario: string;
  documentoReferencia: string;
  tipoDocumento: TipoDocumentoBanco;
  bancoDestino: string;
  tipoCuentaDestino: TipoCuentaBanco;
  monedaCuentaDestino: MonedaBanco;
  numeroCuentaDestino: string;
  moneda: MonedaBanco;
  montoNeto: Prisma.Decimal;
  referenciaPago: string;
}

export interface LotePagosMasivos {
  corridaId: string;
  codigoFondo: string;
  nombreFondo: string;
  fechaPago: Date;
  concepto: string;
  moneda: MonedaBanco;
  instrucciones: readonly InstruccionPagoMasivo[];
}

export interface ArchivoPagosMasivosGenerado {
  formato: string;
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
  hashSha256: string;
  cantidadInstrucciones: number;
  montoTotal: Prisma.Decimal;
  moneda: MonedaBanco;
}

export interface FormatoPagosMasivos {
  readonly codigoFormato: string;
  readonly nombreFormato: string;
  readonly mimeType: string;
  readonly extension: string;
  generar(lote: LotePagosMasivos): ArchivoPagosMasivosGenerado;
}

export class ErrorFormatoPagosMasivos extends Error {
  readonly codigo: string;

  constructor(mensaje: string, codigo = "FORMATO_PAGOS_INVALIDO") {
    super(mensaje);
    this.name = "ErrorFormatoPagosMasivos";
    this.codigo = codigo;
  }
}
