import type {
  EstadoAlta,
  FichaClienteDTO,
  MonedaCuenta,
  OrigenFondos,
  PerfilResultado,
  TipoCuentaBancaria,
  TipoDocumentoCliente,
} from "../../lib/registro";

export interface ActorRegistro {
  id: string;
  email?: string | null;
  rol: string;
}

export interface UsuarioRegistroDb {
  id: string;
  email: string;
  name: string;
  rol: string;
  emailVerified: boolean;
}

export interface FichaClienteDb {
  id: string;
  usuarioId: string;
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
  aceptaPrivacidadEn: Date | null;
  vigenteHasta: Date | null;
  completadaEn: Date | null;
  bancoPago: string | null;
  tipoCuentaPago: TipoCuentaBancaria | null;
  monedaCuentaPago: MonedaCuenta | null;
  numeroCuentaPago: string | null;
  cciPago: string | null;
  titularCuentaPago: string | null;
  titularidadConfirmada: boolean;
  cuentaActualizadaEn: Date | null;
  enviadoRevisionEn: Date | null;
  observacionCumplimiento: string | null;
}

export interface PerfilInversionistaDb {
  id: string;
  usuarioId: string;
  respuestasJson: unknown;
  puntaje: number;
  resultado: PerfilResultado;
  explicacion: string;
  esCalificadoDeclarado: boolean;
  completadoEn: Date;
}

export interface VerificacionCorreoDb {
  id: string;
  identifier: string;
  value: string;
  expiresAt: Date;
}

export interface AuditoriaRegistroInput {
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface RepositorioRegistroTx {
  buscarUsuarioPorEmail(email: string): Promise<UsuarioRegistroDb | null>;
  buscarUsuarioPorId(id: string): Promise<UsuarioRegistroDb | null>;
  crearUsuarioInversionista(input: {
    id: string;
    email: string;
    nombre: string;
    passwordHash: string;
  }): Promise<UsuarioRegistroDb>;
  actualizarNombreUsuario(usuarioId: string, nombre: string): Promise<void>;
  marcarCorreoVerificado(usuarioId: string): Promise<UsuarioRegistroDb>;
  reemplazarTokenVerificacion(input: {
    id: string;
    identifier: string;
    tokenHash: string;
    expiraEn: Date;
  }): Promise<void>;
  buscarTokenVerificacionPorHash(tokenHash: string): Promise<VerificacionCorreoDb | null>;
  consumirTokenVerificacion(id: string, tokenHash: string): Promise<boolean>;
  buscarFichaPorUsuarioId(usuarioId: string): Promise<FichaClienteDb | null>;
  buscarPerfilPorUsuarioId(usuarioId: string): Promise<PerfilInversionistaDb | null>;
  crearFichaInicial(input: {
    usuarioId: string;
    nombres: string;
    apellidos: string;
    telefono: string;
    aceptaPrivacidadEn: Date;
  }): Promise<FichaClienteDb>;
  guardarFichaDatos(input: {
    usuarioId: string;
    estadoAlta: EstadoAlta;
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
    completadaEn: Date;
    vigenteHasta: Date;
    invalidarTitularidadCuenta: boolean;
  }): Promise<FichaClienteDb>;
  actualizarEstadoAltaFicha(input: {
    usuarioId: string;
    estadoAlta: EstadoAlta;
    enviadoRevisionEn?: Date | null;
    limpiarObservacion?: boolean;
  }): Promise<FichaClienteDb>;
  guardarCuentaPagosFicha(input: {
    usuarioId: string;
    bancoPago: string;
    tipoCuentaPago: TipoCuentaBancaria;
    monedaCuentaPago: MonedaCuenta;
    numeroCuentaPago: string;
    cciPago: string | null;
    titularCuentaPago: string;
    titularidadConfirmada: boolean;
    cuentaActualizadaEn: Date;
  }): Promise<FichaClienteDb>;
  upsertPerfilInversionista(input: {
    usuarioId: string;
    respuestasJson: Record<string, string>;
    puntaje: number;
    resultado: PerfilResultado;
    explicacion: string;
    esCalificadoDeclarado: boolean;
    completadoEn: Date;
  }): Promise<PerfilInversionistaDb>;
  registrarAuditoria(input: AuditoriaRegistroInput): Promise<void>;
}

export interface RepositorioRegistro {
  enTransaccion<T>(fn: (tx: RepositorioRegistroTx) => Promise<T>): Promise<T>;
  buscarUsuarioPorId(id: string): Promise<UsuarioRegistroDb | null>;
  buscarFichaPorUsuarioId(usuarioId: string): Promise<FichaClienteDb | null>;
  buscarPerfilPorUsuarioId(usuarioId: string): Promise<PerfilInversionistaDb | null>;
  existeParticipeVinculadoPorUsuarioId(usuarioId: string): Promise<boolean>;
  registrarAuditoria(input: AuditoriaRegistroInput): Promise<void>;
}

export interface RegistrarInversionistaResultado {
  usuarioId: string;
  email: string;
  correoEnviado: boolean;
  proveedorCorreo: "SIMULADO" | "RESEND";
  enlaceVerificacionSimulado: string | null;
}

export interface ReenviarVerificacionResultado {
  ok: true;
  mensaje: string;
  enlaceVerificacionSimulado: string | null;
}

export interface VerificarCorreoResultado {
  ok: true;
  email: string;
  ficha: FichaClienteDTO;
}
