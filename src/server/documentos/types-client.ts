export const TIPOS_DOCUMENTO = [
  "REGLAMENTO",
  "CONTRATO",
  "REPORTE",
  "SESION_SEGUIMIENTO",
  "OTRO",
] as const;

export type TipoDocumentoCodigo = (typeof TIPOS_DOCUMENTO)[number];

export const ETIQUETA_TIPO_DOCUMENTO: Record<TipoDocumentoCodigo, string> = {
  REGLAMENTO: "Reglamento",
  CONTRATO: "Contrato",
  REPORTE: "Reporte",
  SESION_SEGUIMIENTO: "Sesión de seguimiento",
  OTRO: "Otro",
};

export const DESCRIPCION_GRUPO_DOCUMENTO: Record<TipoDocumentoCodigo, string> = {
  REGLAMENTO: "Normas y condiciones vigentes del fondo",
  CONTRATO: "Contratos y anexos emitidos",
  REPORTE: "One Sheet mensual, estados y reportes periódicos",
  SESION_SEGUIMIENTO: "Presentaciones y material de sesiones de seguimiento",
  OTRO: "Otros documentos informativos",
};

export const ACEPTAR_ARCHIVOS_INPUT =
  ".pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain,image/png,image/jpeg";
