import type {
  EstadoAlta,
  MonedaCuenta,
  OrigenFondos,
  TipoCuentaBancaria,
  TipoDocumentoCliente,
} from "../registro/types";

export type ProveedorIdentidadTipo = "SIMULADO" | "DIDIT" | "VERIDAS" | "AUTENTIKAR" | "SOVOS";

export type ResultadoIdentidad = "PENDIENTE" | "VERIFICADA" | "OBSERVADA" | "RECHAZADA";

export type TipoEvidenciaIdentidad = "DNI_ANVERSO" | "DNI_REVERSO" | "SELFIE_PRUEBA_VIDA";

export type NivelRiesgoPlaft = "BAJO" | "MEDIO" | "ALTO";

export type DecisionCumplimiento = "PENDIENTE" | "OBSERVADO" | "APROBADO" | "RECHAZADO";

export type ResultadoListasControl =
  "SIN_COINCIDENCIAS" | "COINCIDENCIA_EN_REVISION" | "COINCIDENCIA_CONFIRMADA";

export type EstadoIdentidadPublico =
  "NO_INICIADA" | "EN_VERIFICACION" | "VERIFICADA" | "REQUIERE_NUEVA_CARGA";

export type EstadoRevisionPublico =
  "NO_INICIADA" | "EN_REVISION" | "OBSERVADA" | "APROBADA" | "RECHAZADA";

export type CodigoErrorCumplimiento =
  | "NO_AUTENTICADO"
  | "SIN_PERMISO"
  | "VALIDACION"
  | "ARCHIVO_INVALIDO"
  | "NO_ENCONTRADO"
  | "FICHA_INCOMPLETA"
  | "CORREO_NO_VERIFICADO"
  | "ESTADO_INVALIDO"
  | "CONFLICTO_PARTICIPE_CORREO"
  | "INTEGRIDAD_ARCHIVO"
  | "CONFIGURACION_ALMACENAMIENTO"
  | "PROVEEDOR_ERROR";

export class ErrorCumplimiento extends Error {
  readonly codigo: CodigoErrorCumplimiento;
  readonly status: number;
  readonly campo?: string;

  constructor(mensaje: string, codigo: CodigoErrorCumplimiento, status = 400, campo?: string) {
    super(mensaje);
    this.name = "ErrorCumplimiento";
    this.codigo = codigo;
    this.status = status;
    this.campo = campo;
  }
}

export interface EvidenciaPublicaDTO {
  tipo: TipoEvidenciaIdentidad;
  etiqueta: string;
  cargada: boolean;
}

/**
 * Vista segura para el inversionista.
 * Explícitamente excluye puntajes, detalles internos del proveedor,
 * listas de control, detalle PEP interno, nivel de riesgo, notas internas,
 * rutas de almacenamiento y hashes de evidencia.
 */
export interface EstadoIdentidadInversionistaDTO {
  estadoAlta: EstadoAlta;
  etiquetaEstadoAlta: string;
  correoVerificado: boolean;
  fichaCompleta: boolean;
  identidadEnviada: boolean;
  estadoIdentidad: EstadoIdentidadPublico;
  etiquetaIdentidad: string;
  fechaUltimaValidacion: string | null;
  evidenciasCargadas: readonly EvidenciaPublicaDTO[];
  revisionEstado: EstadoRevisionPublico;
  etiquetaRevision: string;
  observacionPublica: string | null;
  puedeEnviarIdentidad: boolean;
  puedeIrAMisDatos: boolean;
}

export interface EvidenciaCumplimientoDTO {
  id: string;
  tipo: TipoEvidenciaIdentidad;
  etiqueta: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  hashSha256: string;
  esImagenPrevisualizable: boolean;
  urlDescarga: string;
  urlVistaPrevia: string | null;
  createdAt: string;
}

export interface VerificacionCumplimientoDTO {
  id: string;
  proveedor: ProveedorIdentidadTipo;
  etiquetaProveedor: string;
  referenciaExterna: string;
  resultado: ResultadoIdentidad;
  etiquetaResultado: string;
  puntajeCoincidencia: string | null;
  documentoVigente: boolean | null;
  fechaValidacion: string | null;
  detalleInterno: Record<string, unknown> | null;
  evidencias: readonly EvidenciaCumplimientoDTO[];
  createdAt: string;
}

export interface ResumenRevisionCumplimientoDTO {
  id: string;
  usuarioId: string;
  solicitanteNombre: string;
  solicitanteCorreo: string;
  tipoDocumento: TipoDocumentoCliente | null;
  documentoEnmascarado: string;
  estadoAlta: EstadoAlta;
  resultadoIdentidad: ResultadoIdentidad | null;
  etiquetaIdentidad: string;
  listasControlResultado: ResultadoListasControl;
  etiquetaListasControl: string;
  esPepDeclarado: boolean;
  esPepVerificado: boolean;
  nivelRiesgo: NivelRiesgoPlaft;
  etiquetaNivelRiesgo: string;
  decision: DecisionCumplimiento;
  etiquetaDecision: string;
  revisorCorreo: string | null;
  revisadoEn: string | null;
  participeCreadoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConteosBandejaCumplimiento {
  PENDIENTE: number;
  OBSERVADO: number;
  APROBADO: number;
  RECHAZADO: number;
}

export interface BandejaCumplimientoDTO {
  items: readonly ResumenRevisionCumplimientoDTO[];
  conteos: ConteosBandejaCumplimiento;
}

export interface DetalleExpedienteCumplimientoDTO {
  id: string;
  usuarioId: string;
  fichaClienteId: string;
  solicitanteNombre: string;
  solicitanteCorreo: string;
  correoVerificado: boolean;
  ficha: {
    estadoAlta: EstadoAlta;
    etiquetaEstadoAlta: string;
    tipoDocumento: TipoDocumentoCliente | null;
    documentoEnmascarado: string;
    nombres: string | null;
    apellidos: string | null;
    razonSocial: string | null;
    telefono: string | null;
    direccionCompleta: string | null;
    distrito: string | null;
    ciudad: string | null;
    ocupacion: string | null;
    origenFondos: OrigenFondos | null;
    origenFondosDetalle: string | null;
    esPep: boolean;
    pepDetalle: string | null;
    bancoPago: string | null;
    tipoCuentaPago: TipoCuentaBancaria | null;
    monedaCuentaPago: MonedaCuenta | null;
    cuentaEnmascarada: string;
    titularCuentaPago: string | null;
    titularidadConfirmada: boolean;
    vigenteHasta: string | null;
    enviadoRevisionEn: string | null;
  };
  verificacion: VerificacionCumplimientoDTO | null;
  evaluacion: {
    listasControlResultado: ResultadoListasControl;
    listasControlDetalle: string | null;
    esPepVerificado: boolean;
    pepDetalleInterno: string | null;
    nivelRiesgo: NivelRiesgoPlaft;
    notasInternas: string | null;
    observacionPublica: string | null;
  };
  decision: DecisionCumplimiento;
  etiquetaDecision: string;
  revisorId: string | null;
  revisorCorreo: string | null;
  revisadoEn: string | null;
  participeCreadoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatosEvaluacionPlaftValidados {
  listasControlResultado: ResultadoListasControl;
  listasControlDetalle: string | null;
  esPepVerificado: boolean;
  pepDetalleInterno: string | null;
  nivelRiesgo: NivelRiesgoPlaft;
  notasInternas: string | null;
  observacionPublica: string | null;
}

export interface DatosDecisionCumplimientoValidados {
  decision: Exclude<DecisionCumplimiento, "PENDIENTE">;
  observacionPublica: string | null;
  notasInternas: string | null;
  evaluacionPlaft?: DatosEvaluacionPlaftValidados;
}
