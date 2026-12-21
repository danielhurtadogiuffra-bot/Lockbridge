export const ETAPAS_OPERACION = [
  "PROSPECTO",
  "INFORMACION",
  "EVALUACION",
  "COMITE",
  "FORMALIZACION",
  "DESEMBOLSADO",
] as const;

export type EtapaOperacionCodigo = (typeof ETAPAS_OPERACION)[number];

export const ETIQUETA_ETAPA_OPERACION: Record<EtapaOperacionCodigo, string> = {
  PROSPECTO: "Prospecto",
  INFORMACION: "Información",
  EVALUACION: "Evaluación",
  COMITE: "Comité",
  FORMALIZACION: "Formalización",
  DESEMBOLSADO: "Desembolsado",
};

export const TIPOS_OPERACION_ORIGINACION = [
  "PRESTAMO",
  "TITULIZACION_VARIABLE_CASCADA",
  "TITULIZACION_VARIABLE_PURA",
  "TITULIZACION_FIJA",
] as const;

export type TipoOperacionCodigo = (typeof TIPOS_OPERACION_ORIGINACION)[number];

export const ETIQUETA_TIPO_OPERACION_ORG: Record<TipoOperacionCodigo, string> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable · cascada",
  TITULIZACION_VARIABLE_PURA: "Titulización variable · pura",
  TITULIZACION_FIJA: "Titulización fija · bono",
};

export const DESCRIPCION_TIPO_OPERACION_ORG: Record<TipoOperacionCodigo, string> = {
  PRESTAMO:
    "El fondo presta a la empresa contra garantías, con rentabilidad objetivo fija según cronograma de cuotas.",
  TITULIZACION_VARIABLE_CASCADA:
    "Titulización con rendimiento variable y cascada de pagos: los flujos se aplican en orden (gastos, retorno preferente y utilidad residual).",
  TITULIZACION_VARIABLE_PURA:
    "Titulización con rendimiento variable puro: la utilidad residual se reparte a prorrata, sin prelación.",
  TITULIZACION_FIJA:
    "Titulización de renta fija (bono clásico) con cupón, cronograma de amortización y resguardos financieros.",
};

export const BLOQUES_SOLICITUD = ["EMPRESA", "PLAFT", "PROYECTO"] as const;
export type BloqueSolicitudCodigo = (typeof BLOQUES_SOLICITUD)[number];

export const ETIQUETA_BLOQUE_SOLICITUD: Record<BloqueSolicitudCodigo, string> = {
  EMPRESA: "Empresa",
  PLAFT: "PLAFT",
  PROYECTO: "Proyecto",
};

export const ESTADOS_ITEM_SOLICITUD = ["PENDIENTE", "ENTREGADO", "OBSERVADO", "APROBADO"] as const;
export type EstadoItemSolicitudCodigo = (typeof ESTADOS_ITEM_SOLICITUD)[number];

export const ETIQUETA_ESTADO_ITEM: Record<EstadoItemSolicitudCodigo, string> = {
  PENDIENTE: "Pendiente",
  ENTREGADO: "Entregado",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
};

export const CATEGORIAS_EVALUACION = [
  "Evaluación financiera",
  "Tasación de garantía",
  "Informe legal",
  "Informe técnico",
  "Otro anexo",
] as const;

export interface PlantillaItemSolicitud {
  orden: number;
  bloque: BloqueSolicitudCodigo;
  item: string;
  revisor: string;
}

/**
 * Mismo checklist de solicitud de información para todos los tipos de operación
 * (Préstamo o Titulización variable/fija).
 */
export const PLANTILLA_SOLICITUD_INFORMACION: readonly PlantillaItemSolicitud[] = [
  { orden: 1, bloque: "EMPRESA", item: "Estructura accionaria", revisor: "Legal" },
  {
    orden: 2,
    bloque: "EMPRESA",
    item: "Estados financieros auditados o recientes",
    revisor: "Analista",
  },
  {
    orden: 3,
    bloque: "EMPRESA",
    item: "Detalle de endeudamiento actual",
    revisor: "Analista",
  },
  {
    orden: 4,
    bloque: "PLAFT",
    item: "Vigencia de poder y documento de identidad de representantes",
    revisor: "Cumplimiento",
  },
  {
    orden: 5,
    bloque: "PROYECTO",
    item: "Título de propiedad y partida registral",
    revisor: "Legal",
  },
  {
    orden: 6,
    bloque: "PROYECTO",
    item: "Licencias y permisos aplicables",
    revisor: "Legal",
  },
  {
    orden: 7,
    bloque: "PROYECTO",
    item: "Presupuesto de inversión (CAPEX)",
    revisor: "Analista",
  },
  {
    orden: 8,
    bloque: "PROYECTO",
    item: "Flujo de caja proyectado",
    revisor: "Analista",
  },
];

export const SIN_FONDO_ID = "sin-fondo";
export const NOMBRE_SIN_FONDO = "Sin fondo asignado";
export const DIAS_ALERTA_ETAPA = 14;
export const MONEDAS_ORIGINACION = ["PEN", "USD"] as const;
export type MonedaOriginacion = (typeof MONEDAS_ORIGINACION)[number];
