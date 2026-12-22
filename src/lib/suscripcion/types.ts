import type { ProveedorFirmaTipo, TipoDocumentoSuscripcion } from "../../integrations/firma";

export type MonedaSuscripcion = "PEN" | "USD";
export type TipoRentaSuscripcion = "FIJA" | "VARIABLE";
export type EstadoFondoSuscripcion = "EN_CAPTACION" | "ACTIVO" | "EN_LIQUIDACION" | "LIQUIDADO";
export type EstadoSolicitudSuscripcion =
  | "BORRADOR_DOCUMENTOS"
  | "PENDIENTE_FIRMA"
  | "PENDIENTE_APORTE"
  | "CONFIRMADA"
  | "OBSERVADA"
  | "ANULADA";

export const TIPOS_DOCUMENTO_SUSCRIPCION: readonly TipoDocumentoSuscripcion[] = [
  "CONTRATO_SUSCRIPCION",
  "DECLARACION_JURADA_PARTICIPE",
  "CONSTANCIA_REGLAMENTO",
] as const;

export const ETIQUETA_ESTADO_SOLICITUD: Record<EstadoSolicitudSuscripcion, string> = {
  BORRADOR_DOCUMENTOS: "Borrador de documentos",
  PENDIENTE_FIRMA: "Pendiente de firma",
  PENDIENTE_APORTE: "Pendiente de aporte",
  CONFIRMADA: "Confirmada",
  OBSERVADA: "Observada",
  ANULADA: "Anulada",
};

export const ETIQUETA_TIPO_DOCUMENTO_SUSCRIPCION: Record<TipoDocumentoSuscripcion, string> = {
  CONTRATO_SUSCRIPCION: "Contrato de suscripción",
  DECLARACION_JURADA_PARTICIPE: "Declaración jurada de partícipe",
  CONSTANCIA_REGLAMENTO: "Constancia de recepción del reglamento",
};

export const ETIQUETA_PROVEEDOR_FIRMA: Record<ProveedorFirmaTipo, string> = {
  SIMULADO: "Simulado (desarrollo)",
  KEYNUA: "Keynua",
  SOVOS: "Sovos",
  ECERT: "Ecert",
};

export const ETIQUETA_TIPO_RENTA_SUSCRIPCION: Record<TipoRentaSuscripcion, string> = {
  FIJA: "Renta fija",
  VARIABLE: "Renta variable",
};

export const ETIQUETA_ESTADO_FONDO_SUSCRIPCION: Record<EstadoFondoSuscripcion, string> = {
  EN_CAPTACION: "En captación",
  ACTIVO: "Activo",
  EN_LIQUIDACION: "En liquidación",
  LIQUIDADO: "Liquidado",
};

export interface SeccionDocumentoSuscripcion {
  encabezado: string;
  parrafos: string[];
}

export interface DocumentoSuscripcionGenerado {
  tipo: TipoDocumentoSuscripcion;
  titulo: string;
  subtitulo: string;
  codigoDocumento: string;
  nombreArchivo: string;
  mimeType: "application/pdf";
  fechaTextoLegal: string;
  secciones: SeccionDocumentoSuscripcion[];
}

export interface ConstanciaFirmaDocumentoPdf {
  proveedor: ProveedorFirmaTipo;
  referenciaExterna: string;
  firmadoEn: Date;
  firmanteNombre: string;
  firmanteDocumentoEnmascarado: string;
}

export interface DatosPlantillaSuscripcion {
  solicitudId: string;
  codigoReferenciaAporte: string;
  fecha: Date;
  fondoCodigo: string;
  fondoNombre: string;
  fondoMoneda: MonedaSuscripcion;
  fondoTipoRenta: TipoRentaSuscripcion;
  fondoPlazoMeses: number;
  fondoTasaObjetivoPct: string;
  frecuenciaPagos: string | null;
  monto: string;
  cuentaBanco: string;
  cuentaNumeroEnmascarado: string;
  firmanteNombre: string;
  firmanteTipoPersona: "NATURAL" | "JURIDICA";
  firmanteDocumentoEnmascarado: string;
  firmanteCorreo: string;
  firmanteDireccion: string | null;
  firmanteOrigenFondos: string | null;
  firmanteEsPep: boolean;
}

export type CodigoErrorSuscripcion =
  | "NO_AUTENTICADO"
  | "SIN_PERMISO"
  | "ALTA_NO_APROBADA"
  | "PARTICIPE_NO_VINCULADO"
  | "FONDO_NO_ENCONTRADO"
  | "FONDO_NO_DISPONIBLE"
  | "CUENTA_FONDO_NO_CONFIGURADA"
  | "MONTO_INVALIDO"
  | "VALOR_CUOTA_INVALIDO"
  | "FECHA_INVALIDA"
  | "ACEPTACION_REQUERIDA"
  | "DOCUMENTOS_INCOMPLETOS"
  | "ESTADO_INVALIDO"
  | "OBSERVACION_REQUERIDA"
  | "SOLICITUD_NO_ENCONTRADA"
  | "DOCUMENTO_NO_ENCONTRADO"
  | "RUTA_INVALIDA"
  | "INTEGRIDAD_ARCHIVO"
  | "PROVEEDOR_FIRMA"
  | "CONFIGURACION_ALMACENAMIENTO"
  | "CONFLICTO_CONCURRENCIA";

export class ErrorSuscripcion extends Error {
  readonly codigo: CodigoErrorSuscripcion;
  readonly status: number;
  readonly campo?: string;

  constructor(mensaje: string, codigo: CodigoErrorSuscripcion, status = 400, campo?: string) {
    super(mensaje);
    this.name = "ErrorSuscripcion";
    this.codigo = codigo;
    this.status = status;
    this.campo = campo;
  }
}
