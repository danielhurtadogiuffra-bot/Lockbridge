import type { Prisma } from "@prisma/client";
import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type {
  DecisionVotoComiteCodigo,
  EstadoSesionComiteCodigo,
  ResultadoActaComiteCodigo,
  ResultadoCalculoVotacion,
} from "../../lib/comite";

export type MonedaComite = "PEN" | "USD";

export interface FondoComiteDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaComite;
}

export interface MiembroComiteDTO {
  id: string;
  nombre: string;
  email: string;
}

export interface DocumentoComiteDTO {
  id: string;
  fondoId: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  hashSha256: string;
  createdAt: string;
}

export interface PresentacionComiteDTO {
  id: string;
  operacionId: string;
  documentoId: string;
  version: number;
  esActual: boolean;
  notas: string | null;
  subidoPorCorreo: string;
  createdAt: string;
  documento: DocumentoComiteDTO;
}

export interface VotoComiteDTO {
  id: string;
  sesionId: string;
  operacionId: string;
  presentacionId: string;
  presentacionVersion: number;
  usuarioId: string;
  usuarioNombre: string;
  usuarioCorreo: string;
  decision: DecisionVotoComiteCodigo;
  condicion: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DetalleVotoActa {
  usuarioId: string;
  usuarioNombre: string;
  usuarioCorreo: string;
  decision: DecisionVotoComiteCodigo;
  condicion: string | null;
  emitidoEn: string;
}

export interface ActaComiteDTO {
  id: string;
  codigoActa: string;
  sesionId: string;
  sesionTitulo: string;
  sesionFecha: string;
  operacionId: string;
  operacionNombre: string;
  fondoNombre: string;
  presentacionId: string;
  presentacionVersion: number;
  documentoId: string;
  documentoNombreArchivo: string;
  documentoMimeType: string;
  documentoHashSha256: string;
  resultado: ResultadoActaComiteCodigo;
  condiciones: string | null;
  votosAprobar: number;
  votosCondiciones: number;
  votosRechazar: number;
  totalMiembros: number;
  esVigente: boolean;
  detalleVotos: DetalleVotoActa[];
  emitidaEn: string;
  emitidaPorCorreo: string;
}

export interface SesionAgendaOperacionDTO {
  operacionId: string;
  orden: number;
  nombre: string;
  monto: string;
  moneda: MonedaComite;
  etapa: string;
  comiteCerradaEn: string | null;
  presentacionActualVersion: number | null;
  actaVigenteResultado: ResultadoActaComiteCodigo | null;
  actaVigenteCondiciones: string | null;
  votosEmitidos: number;
}

export interface SesionComiteDTO {
  id: string;
  fondoId: string;
  fondoNombre: string;
  fondoCodigo: string;
  titulo: string;
  fechaProgramada: string;
  lugarOEnlace: string | null;
  estado: EstadoSesionComiteCodigo;
  quorumRequerido: number;
  miembrosPresentesIds: string[];
  quorumConfirmado: boolean;
  quorumConfirmadoEn: string | null;
  creadoPorCorreo: string;
  totalMiembrosFondo: number;
  puedeGestionar: boolean;
  miembrosFondo: MiembroComiteDTO[];
  operaciones: SesionAgendaOperacionDTO[];
}

export interface OperacionElegibleSesionDTO {
  id: string;
  fondoId: string;
  fondoNombre: string;
  nombre: string;
  monto: string;
  moneda: MonedaComite;
  etapa: string;
  presentacionVersion: number | null;
  tienePresentacion: boolean;
}

export interface PanelSesionesComiteDTO {
  usuario: {
    id: string;
    nombre: string;
    rol: string;
  };
  fondos: FondoComiteDTO[];
  fondoFiltroId: string | null;
  puedeCrearSesion: boolean;
  proximas: SesionComiteDTO[];
  anteriores: SesionComiteDTO[];
  operacionesElegibles: OperacionElegibleSesionDTO[];
  miembrosPorFondo: Record<string, MiembroComiteDTO[]>;
}

export interface ConteoVotacionDTO {
  totalMiembros: number;
  umbralMayoria: number;
  votosEmitidos: number;
  votosAprobar: number;
  votosCondiciones: number;
  votosRechazar: number;
  votosAFavor: number;
  resultado: ResultadoCalculoVotacion;
  condicionesConsolidadas: string | null;
}

export interface AnexoEvaluacionResumenDTO {
  id: string;
  categoria: string;
  documentoId: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
}

export interface VistaComiteOperacionDTO {
  operacion: {
    id: string;
    fondoId: string | null;
    fondoNombre: string;
    fondoCodigo: string;
    nombre: string;
    tipo: string;
    monto: string;
    moneda: MonedaComite;
    etapa: string;
    comiteCerradaEn: string | null;
    originadorNombre: string | null;
  };
  permisos: {
    puedeGestionar: boolean;
    puedeVotar: boolean;
    puedePasarAFormalizacion: boolean;
  };
  estaCerradaRechazada: boolean;
  presentacionActual: PresentacionComiteDTO | null;
  presentaciones: PresentacionComiteDTO[];
  miembrosComite: MiembroComiteDTO[];
  sesionActiva: SesionComiteDTO | null;
  sesionesDisponiblesFondo: {
    id: string;
    titulo: string;
    fechaProgramada: string;
    estado: EstadoSesionComiteCodigo;
  }[];
  conteoVotacion: ConteoVotacionDTO;
  votos: VotoComiteDTO[];
  miVoto: VotoComiteDTO | null;
  actaVigente: ActaComiteDTO | null;
  actas: ActaComiteDTO[];
  anexosEvaluacion: AnexoEvaluacionResumenDTO[];
}

// === Registros internos de repositorio ===

export interface DocumentoRegistroComite {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  esActual: boolean;
  ruta: string;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  createdAt: Date;
}

export interface OperacionRegistroComite {
  id: string;
  fondoId: string | null;
  fondo: FondoComiteDTO | null;
  nombre: string;
  tipo: string;
  monto: Prisma.Decimal;
  moneda: MonedaComite;
  etapa: string;
  comiteCerradaEn: Date | null;
  originadorNombre: string | null;
}

export interface PresentacionRegistroComite {
  id: string;
  operacionId: string;
  documentoId: string;
  version: number;
  esActual: boolean;
  notas: string | null;
  subidoPorId: string;
  subidoPorCorreo: string;
  createdAt: Date;
  documento: DocumentoRegistroComite;
}

export interface VotoRegistroComite {
  id: string;
  sesionId: string;
  operacionId: string;
  presentacionId: string;
  presentacionVersion: number;
  usuarioId: string;
  usuarioNombre: string;
  usuarioCorreo: string;
  decision: DecisionVotoComiteCodigo;
  condicion: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ActaRegistroComite {
  id: string;
  codigoActa: string;
  sesionId: string;
  sesionTitulo: string;
  sesionFecha: Date;
  operacionId: string;
  operacionNombre: string;
  fondoId: string;
  fondoNombre: string;
  presentacionId: string;
  presentacionVersion: number;
  documentoId: string;
  documentoNombreArchivo: string;
  documentoMimeType: string;
  documentoHashSha256: string;
  resultado: ResultadoActaComiteCodigo;
  condiciones: string | null;
  votosAprobar: number;
  votosCondiciones: number;
  votosRechazar: number;
  totalMiembros: number;
  esVigente: boolean;
  detalleVotosJson: unknown;
  emitidaEn: Date;
  emitidaPorId: string;
  emitidaPorCorreo: string;
}

export interface SesionAgendaRegistro {
  id: string;
  sesionId: string;
  operacionId: string;
  orden: number;
  operacion: OperacionRegistroComite;
}

export interface SesionRegistroComite {
  id: string;
  fondoId: string;
  fondo: FondoComiteDTO;
  titulo: string;
  fechaProgramada: Date;
  lugarOEnlace: string | null;
  estado: EstadoSesionComiteCodigo;
  quorumRequerido: number;
  miembrosPresentesIds: string[];
  quorumConfirmado: boolean;
  quorumConfirmadoEn: Date | null;
  quorumConfirmadoPorId: string | null;
  creadoPorId: string;
  creadoPorCorreo: string;
  createdAt: Date;
  updatedAt: Date;
  operaciones: SesionAgendaRegistro[];
}

export interface AnexoEvaluacionRegistro {
  id: string;
  categoria: string;
  documentoId: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
}

export interface RegistroAuditoriaComite {
  actorId: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface EntradaSubirPresentacion {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer | Uint8Array;
  notas?: string | null;
  ipAddress?: string | null;
}

export interface EntradaCrearSesion {
  fondoId: string;
  titulo: string;
  fechaProgramada: string | Date;
  lugarOEnlace?: string | null;
  operacionesIds: string[];
  ipAddress?: string | null;
}

export interface EntradaEmitirVoto {
  sesionId?: string;
  decision: string;
  condicion?: string | null;
  ipAddress?: string | null;
}

export interface RepositorioComite {
  listarFondos(fondosIds?: readonly string[]): Promise<FondoComiteDTO[]>;
  obtenerFondoPorId(fondoId: string): Promise<FondoComiteDTO | null>;
  obtenerOperacionPorId(operacionId: string): Promise<OperacionRegistroComite | null>;
  listarOperacionesPorFondos(fondosIds: readonly string[]): Promise<OperacionRegistroComite[]>;
  listarMiembrosComiteFondo(fondoId: string): Promise<MiembroComiteDTO[]>;
  listarPresentacionesOperacion(operacionId: string): Promise<PresentacionRegistroComite[]>;
  listarPresentacionesActualesPorOperaciones(
    operacionIds: readonly string[],
  ): Promise<PresentacionRegistroComite[]>;
  listarAnexosEvaluacion(operacionId: string): Promise<AnexoEvaluacionRegistro[]>;
  listarSesionesPorFondos(fondosIds: readonly string[]): Promise<SesionRegistroComite[]>;
  obtenerSesionPorId(sesionId: string): Promise<SesionRegistroComite | null>;
  listarVotosOperacion(operacionId: string, sesionId?: string): Promise<VotoRegistroComite[]>;
  listarActasOperacion(operacionId: string): Promise<ActaRegistroComite[]>;
  listarActasVigentesPorOperaciones(operacionIds: readonly string[]): Promise<ActaRegistroComite[]>;
  obtenerActaPorId(actaId: string): Promise<ActaRegistroComite | null>;
  obtenerDocumentoComitePorId(documentoId: string): Promise<DocumentoRegistroComite | null>;
  registrarAuditoria(auditoria: RegistroAuditoriaComite): Promise<void>;

  crearPresentacionYReiniciarVotos(input: {
    operacionId: string;
    fondoId: string;
    codigoDocumento: string;
    documento: {
      nombre: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      subidoPorId: string;
      subidoPorCorreo: string;
    };
    notas: string | null;
    subidoPorId: string;
    subidoPorCorreo: string;
    auditoriaSubida: Omit<RegistroAuditoriaComite, "entityId">;
    auditoriaReinicio?: Omit<RegistroAuditoriaComite, "entityId"> | null;
    proximaAccion: string;
  }): Promise<PresentacionRegistroComite>;

  crearSesionConAuditoria(input: {
    fondoId: string;
    titulo: string;
    fechaProgramada: Date;
    lugarOEnlace: string | null;
    quorumRequerido: number;
    operacionesIds: readonly string[];
    creadoPorId: string;
    creadoPorCorreo: string;
    auditoria: Omit<RegistroAuditoriaComite, "entityId">;
  }): Promise<SesionRegistroComite>;

  agregarOperacionASesionConAuditoria(input: {
    sesionId: string;
    operacionId: string;
    auditoria: RegistroAuditoriaComite;
  }): Promise<SesionRegistroComite>;

  confirmarQuorumConAuditoria(input: {
    sesionId: string;
    miembrosPresentesIds: string[];
    confirmadoPorId: string;
    confirmadoEn: Date;
    auditoria: RegistroAuditoriaComite;
  }): Promise<SesionRegistroComite>;

  registrarVotoYActualizarActa(input: {
    sesionId: string;
    operacionId: string;
    presentacionId: string;
    presentacionVersion: number;
    documentoId: string;
    usuarioId: string;
    usuarioNombre: string;
    usuarioCorreo: string;
    decision: DecisionVotoComiteCodigo;
    condicion: string | null;
    totalMiembros: number;
    evaluarActa: (votosActuales: readonly VotoRegistroComite[]) => {
      resultado: ResultadoActaComiteCodigo | null;
      condiciones: string | null;
      votosAprobar: number;
      votosCondiciones: number;
      votosRechazar: number;
      cerrarOperacion: boolean;
      proximaAccion: string | null;
      cerrarSesionSiCompleta: boolean;
    };
    ahora: Date;
    codigoActa: string;
    auditoriaVoto: Omit<RegistroAuditoriaComite, "entityId">;
    ipAddress: string | null;
  }): Promise<{ voto: VotoRegistroComite; acta: ActaRegistroComite | null }>;

  pasarAFormalizacionConAuditoria(input: {
    operacionId: string;
    etapaDesde: Date;
    proximaAccion: string;
    auditoria: RegistroAuditoriaComite;
  }): Promise<void>;
}

export interface DependenciasComite {
  repositorio: RepositorioComite;
  almacenamiento: AlmacenamientoArchivos;
  ahora?: () => Date;
}
