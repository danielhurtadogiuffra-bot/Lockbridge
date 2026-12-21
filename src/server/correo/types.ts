import type {
  EstadoEnvioCorreoCodigo,
  PlantillaCorreoCodigo,
  PreferenciasCorreoDTO,
  ProveedorCorreoCodigo,
} from "../../lib/correo";

export interface ActorCorreo {
  id: string;
  email?: string | null;
  rol: "ADMIN" | "BACKOFFICE" | "INVERSIONES" | "COMITE" | "INVERSIONISTA";
  twoFactorEnabled: boolean;
  requiereCambioClave?: boolean;
}

export interface EventoAuditoriaCorreo {
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface EnvioCorreoDb {
  id: string;
  plantilla: PlantillaCorreoCodigo;
  destinatario: string;
  asunto: string;
  proveedor: ProveedorCorreoCodigo;
  estado: EstadoEnvioCorreoCodigo;
  claveIdempotencia: string | null;
  esPrueba: boolean;
  participeId: string | null;
  usuarioId: string | null;
  fondoId: string | null;
  proveedorMensajeId: string | null;
  html: string | null;
  texto: string | null;
  errorDetalle: string | null;
  enviadoEn: Date | null;
  abiertoEn: Date | null;
  createdAt: Date;
}

export interface CrearEnvioCorreoInput {
  id?: string;
  plantilla: PlantillaCorreoCodigo;
  destinatario: string;
  asunto: string;
  proveedor: ProveedorCorreoCodigo;
  estado: EstadoEnvioCorreoCodigo;
  claveIdempotencia: string | null;
  esPrueba: boolean;
  participeId: string | null;
  usuarioId: string | null;
  fondoId: string | null;
  proveedorMensajeId: string | null;
  html: string | null;
  texto: string | null;
  errorDetalle: string | null;
  enviadoEn: Date | null;
}

export interface ParticipeCorreoInfo {
  id: string;
  nombre: string;
  correo: string;
  usuarioId: string | null;
}

export interface CandidatoOneSheet {
  reporteId: string;
  fondoId: string;
  fondoNombre: string;
  mes: string;
  participeId: string;
  participeNombre: string;
  participeCorreo: string;
  usuarioId: string | null;
}

export interface CandidatoAbono {
  abonoId: string;
  fondoId: string;
  fondoNombre: string;
  participeId: string;
  participeNombre: string;
  participeCorreo: string;
  usuarioId: string | null;
  fechaProgramada: Date;
  fechaPagada: Date | null;
  tipo: "INTERES" | "CAPITAL" | "DIVIDENDO";
  moneda: "PEN" | "USD";
  montoTexto: string;
}

export interface CandidatoInactividad {
  participeId: string;
  participeNombre: string;
  participeCorreo: string;
  usuarioId: string;
  ultimaActividadEn: Date;
}

export interface CandidatoDocumentoFondo {
  documentoId: string;
  fondoId: string;
  fondoNombre: string;
  tipo: "REGLAMENTO" | "CONTRATO" | "REPORTE" | "SESION_SEGUIMIENTO" | "OTRO";
  codigoDocumento: string;
  nombre: string;
  createdAt: Date;
  participeId: string;
  participeNombre: string;
  participeCorreo: string;
  usuarioId: string | null;
}

export interface RepositorioCorreo {
  buscarEnvioPorId(id: string): Promise<EnvioCorreoDb | null>;
  buscarEnvioPorClaveIdempotencia(clave: string): Promise<EnvioCorreoDb | null>;
  crearEnvio(input: CrearEnvioCorreoInput): Promise<EnvioCorreoDb>;
  listarEnviosRecientes(limite: number): Promise<EnvioCorreoDb[]>;
  listarTodosLosEnviosResumen(): Promise<
    Array<{
      plantilla: PlantillaCorreoCodigo;
      estado: EstadoEnvioCorreoCodigo;
      esPrueba: boolean;
      enviadoEn: Date | null;
      abiertoEn: Date | null;
    }>
  >;
  marcarEnvioAbierto(id: string, abiertoEn: Date): Promise<EnvioCorreoDb | null>;
  obtenerPreferenciasPorParticipeId(participeId: string): Promise<PreferenciasCorreoDTO | null>;
  guardarPreferenciasPorParticipeId(
    participeId: string,
    preferencias: PreferenciasCorreoDTO,
  ): Promise<PreferenciasCorreoDTO>;
  buscarParticipePorUsuarioId(usuarioId: string): Promise<ParticipeCorreoInfo | null>;
  obtenerEstadoReglasDesdeAuditoria(): Promise<Partial<Record<PlantillaCorreoCodigo, boolean>>>;
  registrarAuditoria(evento: EventoAuditoriaCorreo): Promise<void>;
  listarCandidatosOneSheet(mesAnterior: string): Promise<CandidatoOneSheet[]>;
  listarCandidatosProximoAbono(desde: Date, hasta: Date): Promise<CandidatoAbono[]>;
  listarCandidatosConfirmacionAbono(desde: Date): Promise<CandidatoAbono[]>;
  listarCandidatosInactividad(antesDe: Date): Promise<CandidatoInactividad[]>;
  listarCandidatosDocumentos(desde: Date): Promise<CandidatoDocumentoFondo[]>;
}

export interface ResumenTareaCron {
  evaluados: number;
  enviados: number;
  omitidos: number;
  fallidos: number;
  nota?: string;
}

export interface ResultadoCronCorreos {
  ejecutadoEn: string;
  proveedor: ProveedorCorreoCodigo;
  tareas: Record<string, ResumenTareaCron>;
}
