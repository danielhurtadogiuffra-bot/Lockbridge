export type ProveedorFirmaTipo = "SIMULADO" | "KEYNUA" | "SOVOS" | "ECERT";

export type TipoDocumentoSuscripcion =
  "CONTRATO_SUSCRIPCION" | "DECLARACION_JURADA_PARTICIPE" | "CONSTANCIA_REGLAMENTO";

export interface DocumentoParaFirma {
  tipo: TipoDocumentoSuscripcion;
  titulo: string;
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}

export interface DatosFirmante {
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
  ipAddress: string | null;
}

export interface EntradaSobreFirma {
  solicitudId: string;
  fondoCodigo: string;
  fondoNombre: string;
  monto: string;
  moneda: "PEN" | "USD";
  codigoReferenciaAporte: string;
  firmante: DatosFirmante;
  documentos: readonly DocumentoParaFirma[];
  /**
   * Transformación opcional que permite incorporar el bloque visual de constancia
   * de firma electrónica en el binario final antes de calcular su hash SHA-256.
   */
  incorporarConstancia?: (
    documento: DocumentoParaFirma,
    meta: {
      proveedor: ProveedorFirmaTipo;
      referenciaExterna: string;
      firmadoEn: Date;
      firmanteNombre: string;
      firmanteDocumentoEnmascarado: string;
    },
  ) => Buffer;
}

export interface DocumentoFirmadoResultado {
  tipo: TipoDocumentoSuscripcion;
  nombreArchivo: string;
  mimeType: string;
  contenidoFirmado: Buffer;
  hashSha256: string;
  referenciaExterna: string;
  firmadoEn: Date;
}

export interface ResultadoSobreFirma {
  proveedor: ProveedorFirmaTipo;
  referenciaSobre: string;
  firmadoEn: Date;
  documentos: DocumentoFirmadoResultado[];
  detalleInterno: Record<string, unknown>;
}

export interface ProveedorFirma {
  readonly tipo: ProveedorFirmaTipo;
  generarSobreFirma(entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma>;
  iniciarYConfirmarFirma(entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma>;
}

export class ErrorProveedorFirma extends Error {
  readonly proveedor: string;
  readonly codigo: "PROVEEDOR_NO_CONFIGURADO" | "PROVEEDOR_INVALIDO" | "ERROR_FIRMA";

  constructor(
    mensaje: string,
    proveedor: string,
    codigo: "PROVEEDOR_NO_CONFIGURADO" | "PROVEEDOR_INVALIDO" | "ERROR_FIRMA",
  ) {
    super(mensaje);
    this.name = "ErrorProveedorFirma";
    this.proveedor = proveedor;
    this.codigo = codigo;
  }
}

const MAPA_PROVEEDORES: Record<string, ProveedorFirmaTipo> = {
  simulado: "SIMULADO",
  keynua: "KEYNUA",
  sovos: "SOVOS",
  ecert: "ECERT",
};

export function resolverTipoProveedorFirma(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ProveedorFirmaTipo {
  const crudo = env.FIRMA_PROVEEDOR?.trim().toLowerCase();
  if (!crudo) {
    return "SIMULADO";
  }

  const resuelto = MAPA_PROVEEDORES[crudo];
  if (!resuelto) {
    throw new ErrorProveedorFirma(
      `Proveedor de firma no reconocido en FIRMA_PROVEEDOR: ${crudo}. Valores válidos: simulado, keynua, sovos, ecert.`,
      crudo,
      "PROVEEDOR_INVALIDO",
    );
  }
  return resuelto;
}
