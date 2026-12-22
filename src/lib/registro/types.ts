export type EstadoAlta =
  | "CORREO_PENDIENTE"
  | "EN_COMPLETADO"
  | "PENDIENTE_VERIFICACION"
  | "APROBADO"
  | "OBSERVADO"
  | "RECHAZADO";

export type TipoDocumentoCliente = "DNI" | "CE" | "RUC";

export type OrigenFondos =
  "INGRESOS_TRABAJO" | "VENTA_INMUEBLE" | "HERENCIA" | "AHORROS" | "UTILIDADES_EMPRESA" | "OTRO";

export type PerfilResultado = "CONSERVADOR" | "MODERADO" | "DINAMICO";

export type TipoCuentaBancaria = "AHORROS" | "CORRIENTE" | "CCI";

export type MonedaCuenta = "PEN" | "USD";

export type CodigoErrorRegistro =
  | "VALIDACION"
  | "CORREO_DUPLICADO"
  | "TOKEN_INVALIDO"
  | "TOKEN_EXPIRADO"
  | "NO_AUTENTICADO"
  | "SIN_PERMISO"
  | "TITULAR_NO_COINCIDE"
  | "FICHA_INCOMPLETA"
  | "ESTADO_INVALIDO"
  | "NO_ENCONTRADO";

export class ErrorRegistro extends Error {
  readonly codigo: CodigoErrorRegistro;
  readonly status: number;
  readonly campo?: string;

  constructor(mensaje: string, codigo: CodigoErrorRegistro, status = 400, campo?: string) {
    super(mensaje);
    this.name = "ErrorRegistro";
    this.codigo = codigo;
    this.status = status;
    this.campo = campo;
  }
}

export interface RespuestasPerfilInversionista {
  experiencia: string;
  reaccionCaida: string;
  proporcionPatrimonio: string;
  horizonte: string;
  objetivo: string;
}

export interface ResultadoCalculoPerfil {
  puntaje: number;
  resultado: PerfilResultado;
  etiqueta: string;
  explicacion: string;
  plazoReferencial: string;
  respuestas: RespuestasPerfilInversionista;
}

export interface FichaClienteDTO {
  id: string;
  estadoAlta: EstadoAlta;
  tipoDocumento: TipoDocumentoCliente | null;
  numeroDocumento: string | null;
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
  aceptaPrivacidad: boolean;
  aceptaPrivacidadEn: string | null;
  vigenteHasta: string | null;
  completadaEn: string | null;
  bancoPago: string | null;
  tipoCuentaPago: TipoCuentaBancaria | null;
  monedaCuentaPago: MonedaCuenta | null;
  numeroCuentaPago: string | null;
  cciPago: string | null;
  titularCuentaPago: string | null;
  titularidadConfirmada: boolean;
  cuentaActualizadaEn: string | null;
  enviadoRevisionEn: string | null;
  observacionCumplimiento: string | null;
}

export interface PerfilInversionistaDTO {
  id: string;
  respuestas: RespuestasPerfilInversionista;
  puntaje: number;
  resultado: PerfilResultado;
  etiqueta: string;
  explicacion: string;
  esCalificadoDeclarado: boolean;
  completadoEn: string;
}

export interface ProgresoAltaDTO {
  estadoAlta: EstadoAlta;
  etiquetaEstado: string;
  correoVerificado: boolean;
  fichaCompleta: boolean;
  fichaVencida: boolean;
  fichaPorVencer: boolean;
  diasParaVencimiento: number | null;
  perfilCompleto: boolean;
  cuentaPagosCompleta: boolean;
  titularCuentaCoincide: boolean;
  listoParaRevision: boolean;
  puedeEnviarRevision: boolean;
  pasosCompletados: number;
  totalPasos: number;
}

export interface MisDatosRegistroDTO {
  usuario: {
    id: string;
    nombre: string;
    email: string;
    emailVerified: boolean;
  };
  ficha: FichaClienteDTO | null;
  perfil: PerfilInversionistaDTO | null;
  tieneParticipeVinculado: boolean;
  progreso: ProgresoAltaDTO;
}

export interface DatosRegistroValidados {
  nombres: string;
  apellidos: string;
  email: string;
  telefono: string;
  password: string;
  aceptaPrivacidad: true;
}

export interface DatosFichaValidados {
  tipoDocumento: TipoDocumentoCliente;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  razonSocial: string | null;
  telefono: string;
  direccionCompleta: string;
  distrito: string | null;
  ciudad: string | null;
  ocupacion: string;
  origenFondos: OrigenFondos;
  origenFondosDetalle: string | null;
  esPep: boolean;
  pepDetalle: string | null;
}

export interface DatosCuentaPagosValidados {
  bancoPago: string;
  tipoCuentaPago: TipoCuentaBancaria;
  monedaCuentaPago: MonedaCuenta;
  numeroCuentaPago: string;
  cciPago: string | null;
  titularCuentaPago: string;
  titularidadConfirmada: true;
}
