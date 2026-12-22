import type { RolUsuario } from "../../lib/acceso";

export type EstadoInvitacion = "PENDIENTE" | "ACTIVADA" | "VENCIDA" | "REVOCADA";
export type MotivoInvitacionInvalida = "INVALIDA" | "USADA" | "REVOCADA" | "VENCIDA";

export interface ActorAuditoria {
  id: string;
  email?: string | null;
  rol: RolUsuario;
  twoFactorEnabled: boolean;
  autenticadoConMicrosoft?: boolean;
  requiereCambioClave?: boolean;
}

export interface EventoAuditoriaNuevo {
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface UsuarioRegistroDb {
  id: string;
  email: string;
  name: string;
  rol: RolUsuario;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  requiereCambioClave: boolean;
  createdAt: Date;
}

export interface FondoResumenUsuario {
  id: string;
  codigo: string;
  nombre: string;
  moneda: "PEN" | "USD";
}

export interface ParticipeResumenUsuario {
  id: string;
  nombre: string;
  correo: string;
  documentoEnmascarado: string;
  usuarioId: string | null;
}

export interface OriginadorResumenUsuario {
  id: string;
  razonSocial: string;
  ruc: string;
  contactoNombre: string;
  usuarioId: string | null;
}

export interface AsignacionUsuarioDb {
  fondoId: string;
  rol: RolUsuario;
}

export interface InvitacionRegistroDb {
  id: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  fondosIds: string[];
  participeId: string | null;
  originadorId: string | null;
  tokenHash: string;
  expiraEn: Date;
  usadaEn: Date | null;
  revocadaEn: Date | null;
  invitadoPorId: string;
  invitadoPorCorreo: string;
  usuarioCreadoId: string | null;
  createdAt: Date;
}

export interface UsuarioPanelItem {
  id: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  twoFactorEnabled: boolean;
  requiereCambioClave: boolean;
  createdAt: string;
  fondos: FondoResumenUsuario[];
  participe: {
    id: string;
    nombre: string;
    correo: string;
    documentoEnmascarado: string;
  } | null;
  originador: {
    id: string;
    razonSocial: string;
    ruc: string;
  } | null;
}

export interface InvitacionPanelItem {
  id: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  fondosIds: string[];
  fondosEtiquetas: string[];
  participeId: string | null;
  participeNombre: string | null;
  originadorId: string | null;
  originadorNombre: string | null;
  expiraEn: string;
  usadaEn: string | null;
  revocadaEn: string | null;
  invitadoPorCorreo: string;
  createdAt: string;
  estado: EstadoInvitacion;
}

export interface PanelUsuariosRespuesta {
  usuarios: UsuarioPanelItem[];
  invitaciones: InvitacionPanelItem[];
  fondosDisponibles: FondoResumenUsuario[];
  participes: ParticipeResumenUsuario[];
  originadores: OriginadorResumenUsuario[];
}

export type ConsultaInvitacionRespuesta =
  | {
      valida: true;
      email: string;
      nombre: string;
      rol: RolUsuario;
      requiereSegundoFactor: boolean;
      expiraEn: string;
    }
  | {
      valida: false;
      motivo: MotivoInvitacionInvalida;
      mensaje: string;
    };

export interface CrearAdminEntrada {
  correo: string;
  nombre: string;
  passwordTemporal: string | undefined;
}

export interface CrearAdminResultado {
  id: string;
  email: string;
  nombre: string;
  rol: "ADMIN";
  requiereCambioClave: true;
}

export interface InvitarUsuarioEntrada {
  actor: ActorAuditoria;
  email: string;
  nombre: string;
  rol: RolUsuario;
  fondosIds?: string[];
  participeId?: string | null;
  originadorId?: string | null;
  baseUrl: string;
  ipAddress?: string | null;
}

export interface ResultadoCorreoInvitacion {
  enviado: boolean;
  proveedor: "SIMULADO" | "RESEND";
  envioId: string | null;
  error: string | null;
}

export interface InvitarUsuarioResultado {
  invitacion: InvitacionPanelItem;
  enlaceActivacion: string;
  correoInvitacion?: ResultadoCorreoInvitacion;
}

export interface ActivarInvitacionEntrada {
  token: string;
  password: string;
  ipAddress?: string | null;
}

export interface ActivarInvitacionResultado {
  usuarioId: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  requiereSegundoFactor: boolean;
  participeVinculadoId: string | null;
  originadorVinculadoId: string | null;
}

export interface RevocarInvitacionEntrada {
  actor: ActorAuditoria;
  invitacionId: string;
  ipAddress?: string | null;
}

export interface VincularParticipeEntrada {
  actor: ActorAuditoria;
  usuarioId: string;
  participeId: string | null;
  ipAddress?: string | null;
}

export interface VincularParticipeResultado {
  usuarioId: string;
  participeId: string | null;
  participeAnteriorId: string | null;
}

export interface CambiarClaveTemporalEntrada {
  usuarioId: string;
  claveActual: string;
  claveNueva: string;
  ipAddress?: string | null;
}

export interface RepositorioUsuariosTx {
  buscarUsuarioPorEmail(email: string): Promise<UsuarioRegistroDb | null>;
  buscarUsuarioPorId(id: string): Promise<UsuarioRegistroDb | null>;
  crearUsuarioConCredencial(input: {
    id: string;
    email: string;
    nombre: string;
    rol: RolUsuario;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    requiereCambioClave: boolean;
    passwordHash: string;
  }): Promise<UsuarioRegistroDb>;
  obtenerPasswordHashCredencial(usuarioId: string): Promise<string | null>;
  actualizarPasswordYQuitarCambioObligatorio(input: {
    usuarioId: string;
    passwordHash: string;
  }): Promise<void>;
  crearAsignacionesFondo(input: {
    usuarioId: string;
    fondosIds: string[];
    rol: RolUsuario;
  }): Promise<void>;
  listarFondosPorIds(ids: string[]): Promise<FondoResumenUsuario[]>;
  buscarParticipePorId(id: string): Promise<ParticipeResumenUsuario | null>;
  buscarParticipePorUsuarioId(usuarioId: string): Promise<ParticipeResumenUsuario | null>;
  actualizarUsuarioIdParticipe(participeId: string, usuarioId: string | null): Promise<void>;
  buscarOriginadorPorId(id: string): Promise<OriginadorResumenUsuario | null>;
  vincularOriginadorSiDisponible(originadorId: string, usuarioId: string): Promise<boolean>;
  buscarInvitacionPorId(id: string): Promise<InvitacionRegistroDb | null>;
  buscarInvitacionPorTokenHash(tokenHash: string): Promise<InvitacionRegistroDb | null>;
  buscarInvitacionPendientePorParticipe(
    participeId: string,
    ahora: Date,
  ): Promise<InvitacionRegistroDb | null>;
  buscarInvitacionPendientePorOriginador(
    originadorId: string,
    ahora: Date,
  ): Promise<InvitacionRegistroDb | null>;
  revocarInvitacionesPendientesPorEmail(email: string, ahora: Date): Promise<number>;
  crearInvitacion(input: {
    id: string;
    email: string;
    nombre: string;
    rol: RolUsuario;
    fondosIds: string[];
    participeId: string | null;
    originadorId: string | null;
    tokenHash: string;
    expiraEn: Date;
    invitadoPorId: string;
    invitadoPorCorreo: string;
  }): Promise<InvitacionRegistroDb>;
  marcarInvitacionUsada(input: {
    invitacionId: string;
    usadaEn: Date;
    usuarioCreadoId: string;
  }): Promise<void>;
  marcarInvitacionRevocada(invitacionId: string, revocadaEn: Date): Promise<void>;
  registrarAuditoria(evento: EventoAuditoriaNuevo): Promise<void>;
}

export interface RepositorioUsuarios {
  enTransaccion<T>(fn: (tx: RepositorioUsuariosTx) => Promise<T>): Promise<T>;
  listarUsuariosConRelaciones(): Promise<
    Array<
      UsuarioRegistroDb & {
        asignaciones: AsignacionUsuarioDb[];
        participe: ParticipeResumenUsuario | null;
        originador: OriginadorResumenUsuario | null;
      }
    >
  >;
  listarInvitaciones(): Promise<InvitacionRegistroDb[]>;
  listarFondos(): Promise<FondoResumenUsuario[]>;
  listarParticipes(): Promise<ParticipeResumenUsuario[]>;
  listarOriginadores(): Promise<OriginadorResumenUsuario[]>;
  buscarInvitacionPorTokenHash(tokenHash: string): Promise<InvitacionRegistroDb | null>;
}
