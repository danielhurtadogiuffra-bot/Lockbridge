export const VIAS_FORMALIZACION = [
  "NOTARIAL",
  "NOTARIAL_SUNARP",
  "FIRMA_ELECTRONICA",
  "CARGA_PLATAFORMA",
  "PLATAFORMA",
  "SUNAT_BANCO",
  "REGISTRO_TITULIZADORA",
] as const;

export type ViaFormalizacionCodigo = (typeof VIAS_FORMALIZACION)[number];

export const ETIQUETA_VIA_FORMALIZACION: Record<ViaFormalizacionCodigo, string> = {
  NOTARIAL: "Notaría",
  NOTARIAL_SUNARP: "Notaría + SUNARP",
  FIRMA_ELECTRONICA: "Firma electrónica",
  CARGA_PLATAFORMA: "Carga en plataforma",
  PLATAFORMA: "Plataforma",
  SUNAT_BANCO: "SUNAT y banco",
  REGISTRO_TITULIZADORA: "Registro de la titulizadora",
};

export const ESTADOS_ITEM_FORMALIZACION = [
  "BORRADOR",
  "PENDIENTE",
  "EN_FIRMA",
  "FIRMADO",
  "NO_APLICA",
] as const;

export type EstadoItemFormalizacionCodigo = (typeof ESTADOS_ITEM_FORMALIZACION)[number];

export const ETIQUETA_ESTADO_FORMALIZACION: Record<EstadoItemFormalizacionCodigo, string> = {
  BORRADOR: "Borrador",
  PENDIENTE: "Pendiente",
  EN_FIRMA: "En firma",
  FIRMADO: "Firmado",
  NO_APLICA: "No aplica",
};

export const TIPOS_OPERACION_FORMALIZACION = [
  "PRESTAMO",
  "TITULIZACION_VARIABLE_CASCADA",
  "TITULIZACION_VARIABLE_PURA",
  "TITULIZACION_FIJA",
] as const;

export type TipoOperacionFormalizacionCodigo = (typeof TIPOS_OPERACION_FORMALIZACION)[number];

export const ETIQUETA_TIPO_OPERACION_FORMALIZACION: Record<
  TipoOperacionFormalizacionCodigo,
  string
> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable · cascada",
  TITULIZACION_VARIABLE_PURA: "Titulización variable · pura",
  TITULIZACION_FIJA: "Titulización fija · bono",
};

export const DESCRIPCION_TIPO_OPERACION_FORMALIZACION: Record<
  TipoOperacionFormalizacionCodigo,
  string
> = {
  PRESTAMO:
    "El fondo presta a la empresa contra garantías, con rentabilidad objetivo fija según cronograma de cuotas.",
  TITULIZACION_VARIABLE_CASCADA:
    "Titulización con rendimiento variable y cascada de pagos: los flujos se aplican en orden (gastos, retorno preferente y utilidad residual).",
  TITULIZACION_VARIABLE_PURA:
    "Titulización con rendimiento variable puro: la utilidad residual se reparte a prorrata, sin prelación.",
  TITULIZACION_FIJA:
    "Titulización de renta fija (bono clásico) con cupón, cronograma de amortización y resguardos financieros (covenants).",
};

export const MONEDAS_FORMALIZACION = ["PEN", "USD"] as const;
export type MonedaFormalizacion = (typeof MONEDAS_FORMALIZACION)[number];

export const TEXTO_DESEMBOLSO_BLOQUEADO = "Desembolso habilitado cuando todo esté firmado";
export const TEXTO_EN_SUPERVISION = "En supervisión";

export interface PlantillaItemFormalizacion {
  orden: number;
  nombre: string;
  firmantes: string;
  via: ViaFormalizacionCodigo;
  esOpcional: boolean;
}

export interface ProgresoFormalizacion {
  total: number;
  completos: number;
  obligatoriosTotal: number;
  obligatoriosCompletos: number;
  opcionalesTotal: number;
  opcionalesCompletos: number;
  opcionalesNoAplica: number;
  pendientes: number;
  todosCompletos: boolean;
  faltantesNombres: string[];
}

export class ErrorFormalizacion extends Error {
  readonly codigo: string;
  readonly statusHttp: number;

  constructor(mensaje: string, codigo = "ERROR_FORMALIZACION", statusHttp = 400) {
    super(mensaje);
    this.name = "ErrorFormalizacion";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}
