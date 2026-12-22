import type { Prisma } from "@prisma/client";
import type {
  DecisionCumplimiento,
  NivelRiesgoPlaft,
  ProveedorIdentidadTipo,
  ResultadoIdentidad,
  ResultadoListasControl,
  TipoEvidenciaIdentidad,
} from "../../lib/cumplimiento";
import type {
  EstadoAlta,
  MonedaCuenta,
  OrigenFondos,
  TipoCuentaBancaria,
  TipoDocumentoCliente,
} from "../../lib/registro/types";

export interface ActorCumplimiento {
  id: string;
  email?: string | null;
  nombre?: string | null;
  rol: string;
  twoFactorEnabled: boolean;
  autenticadoConMicrosoft?: boolean;
  requiereCambioClave?: boolean;
}

export interface UsuarioCumplimientoDb {
  id: string;
  email: string;
  name: string;
  rol: string;
  emailVerified: boolean;
}

export interface FichaCumplimientoDb {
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
  vigenteHasta: Date | null;
  bancoPago: string | null;
  tipoCuentaPago: TipoCuentaBancaria | null;
  monedaCuentaPago: MonedaCuenta | null;
  numeroCuentaPago: string | null;
  titularCuentaPago: string | null;
  titularidadConfirmada: boolean;
  enviadoRevisionEn: Date | null;
  observacionCumplimiento: string | null;
}

export interface EvidenciaIdentidadDb {
  id: string;
  verificacionId: string;
  tipo: TipoEvidenciaIdentidad;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  ruta: string;
  hashSha256: string;
  createdAt: Date;
}

export interface VerificacionIdentidadDb {
  id: string;
  usuarioId: string;
  fichaClienteId: string | null;
  proveedor: ProveedorIdentidadTipo;
  referenciaExterna: string;
  resultado: ResultadoIdentidad;
  puntajeCoincidencia: Prisma.Decimal | null;
  documentoVigente: boolean | null;
  fechaValidacion: Date | null;
  detalleInterno: unknown;
  createdAt: Date;
  updatedAt: Date;
  evidencias: EvidenciaIdentidadDb[];
}

export interface RevisionCumplimientoDb {
  id: string;
  usuarioId: string;
  fichaClienteId: string;
  verificacionId: string | null;
  listasControlResultado: ResultadoListasControl;
  listasControlDetalle: string | null;
  esPepVerificado: boolean;
  pepDetalleInterno: string | null;
  nivelRiesgo: NivelRiesgoPlaft;
  decision: DecisionCumplimiento;
  observacionPublica: string | null;
  notasInternas: string | null;
  revisorId: string | null;
  revisorCorreo: string | null;
  revisadoEn: Date | null;
  participeCreadoId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RevisionConRelacionesDb extends RevisionCumplimientoDb {
  usuario: UsuarioCumplimientoDb;
  fichaCliente: FichaCumplimientoDb;
  verificacion: VerificacionIdentidadDb | null;
}

export interface ParticipeCumplimientoDb {
  id: string;
  usuarioId: string | null;
  correo: string;
  tipoPersona: "NATURAL" | "JURIDICA";
  nombre: string;
  documentoEnmascarado: string;
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancaria | null;
  monedaCuentaAbono: MonedaCuenta | null;
  numeroCuentaAbono: string | null;
}

export interface AuditoriaCumplimientoInput {
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface RepositorioCumplimientoTx {
  buscarUsuarioPorId(usuarioId: string): Promise<UsuarioCumplimientoDb | null>;
  buscarFichaPorUsuarioId(usuarioId: string): Promise<FichaCumplimientoDb | null>;
  buscarUltimaVerificacionPorUsuario(usuarioId: string): Promise<VerificacionIdentidadDb | null>;
  buscarUltimaRevisionPorFicha(fichaClienteId: string): Promise<RevisionCumplimientoDb | null>;
  buscarRevisionConRelaciones(revisionId: string): Promise<RevisionConRelacionesDb | null>;
  crearVerificacionIdentidad(input: {
    id: string;
    usuarioId: string;
    fichaClienteId: string;
    proveedor: ProveedorIdentidadTipo;
    referenciaExterna: string;
    resultado: ResultadoIdentidad;
    puntajeCoincidencia: Prisma.Decimal | null;
    documentoVigente: boolean | null;
    fechaValidacion: Date;
    detalleInterno: Record<string, unknown>;
  }): Promise<VerificacionIdentidadDb>;
  crearEvidenciaIdentidad(input: {
    verificacionId: string;
    tipo: TipoEvidenciaIdentidad;
    nombreArchivo: string;
    mimeType: string;
    tamanoBytes: number;
    ruta: string;
    hashSha256: string;
  }): Promise<EvidenciaIdentidadDb>;
  crearRevisionCumplimiento(input: {
    usuarioId: string;
    fichaClienteId: string;
    verificacionId: string;
  }): Promise<RevisionCumplimientoDb>;
  actualizarRevisionParaReenvio(input: {
    revisionId: string;
    verificacionId: string;
  }): Promise<RevisionCumplimientoDb>;
  actualizarFichaEstadoAlta(input: {
    fichaClienteId: string;
    estadoAlta: EstadoAlta;
    enviadoRevisionEn?: Date;
    observacionCumplimiento: string | null;
  }): Promise<void>;
  actualizarEvaluacionRevision(input: {
    revisionId: string;
    listasControlResultado: ResultadoListasControl;
    listasControlDetalle: string | null;
    esPepVerificado: boolean;
    pepDetalleInterno: string | null;
    nivelRiesgo: NivelRiesgoPlaft;
    notasInternas: string | null;
    observacionPublica: string | null;
  }): Promise<RevisionCumplimientoDb>;
  aplicarDecisionRevision(input: {
    revisionId: string;
    decision: Exclude<DecisionCumplimiento, "PENDIENTE">;
    observacionPublica: string | null;
    notasInternas?: string | null;
    revisorId: string;
    revisorCorreo: string;
    revisadoEn: Date;
    participeCreadoId?: string | null;
  }): Promise<RevisionCumplimientoDb>;
  /**
   * Busca exclusivamente por Participe.usuarioId.
   * Nunca debe implementarse respaldo por correo.
   */
  buscarParticipePorUsuarioId(usuarioId: string): Promise<ParticipeCumplimientoDb | null>;
  /**
   * Detecta si otro registro (sin vínculo o vinculado a otro usuario)
   * ya ocupa el mismo correo, únicamente para retornar 409 Conflict sin enlazar.
   */
  existeParticipeConCorreoDistintoUsuario(correo: string, usuarioId: string): Promise<boolean>;
  crearParticipeDesdeAlta(input: {
    usuarioId: string;
    correo: string;
    tipoPersona: "NATURAL" | "JURIDICA";
    nombre: string;
    documentoEnmascarado: string;
    bancoAbono: string | null;
    tipoCuentaAbono: TipoCuentaBancaria | null;
    monedaCuentaAbono: MonedaCuenta | null;
    numeroCuentaAbono: string | null;
  }): Promise<ParticipeCumplimientoDb>;
  actualizarParticipeVinculado(input: {
    participeId: string;
    tipoPersona: "NATURAL" | "JURIDICA";
    nombre: string;
    documentoEnmascarado: string;
    bancoAbono: string | null;
    tipoCuentaAbono: TipoCuentaBancaria | null;
    monedaCuentaAbono: MonedaCuenta | null;
    numeroCuentaAbono: string | null;
  }): Promise<ParticipeCumplimientoDb>;
  registrarAuditoria(input: AuditoriaCumplimientoInput): Promise<void>;
}

export interface RepositorioCumplimiento {
  enTransaccion<T>(fn: (tx: RepositorioCumplimientoTx) => Promise<T>): Promise<T>;
  buscarUsuarioPorId(usuarioId: string): Promise<UsuarioCumplimientoDb | null>;
  buscarFichaPorUsuarioId(usuarioId: string): Promise<FichaCumplimientoDb | null>;
  buscarUltimaVerificacionPorUsuario(usuarioId: string): Promise<VerificacionIdentidadDb | null>;
  buscarUltimaRevisionPorFicha(fichaClienteId: string): Promise<RevisionCumplimientoDb | null>;
  listarRevisiones(decision?: DecisionCumplimiento): Promise<RevisionConRelacionesDb[]>;
  contarRevisionesPorDecision(): Promise<Record<DecisionCumplimiento, number>>;
  buscarRevisionConRelaciones(revisionId: string): Promise<RevisionConRelacionesDb | null>;
  buscarEvidenciaPorId(evidenciaId: string): Promise<EvidenciaIdentidadDb | null>;
  registrarAuditoria(input: AuditoriaCumplimientoInput): Promise<void>;
}

export interface ResultadoDescargaEvidencia {
  evidenciaId: string;
  verificacionId: string;
  buffer: Buffer;
  mimeType: string;
  nombreArchivo: string;
  hashSha256: string;
  inlinePermitido: boolean;
}
