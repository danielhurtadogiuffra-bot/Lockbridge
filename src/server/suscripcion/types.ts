import type { Prisma } from "@prisma/client";
import type { ProveedorFirmaTipo, TipoDocumentoSuscripcion } from "../../integrations/firma";
import type { UsuarioAcceso } from "../../lib/acceso";
import type {
  DocumentoSuscripcionGenerado,
  EstadoFondoSuscripcion,
  EstadoSolicitudSuscripcion,
  MonedaSuscripcion,
  TipoRentaSuscripcion,
} from "../../lib/suscripcion";

export type ActorSuscripcion = UsuarioAcceso;

export interface CuentaBancariaFondoDb {
  id: string;
  fondoId: string;
  banco: string;
  moneda: MonedaSuscripcion;
  numeroEnmascarado: string;
}

export interface FondoDisponibleDb {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaSuscripcion;
  tipoRenta: TipoRentaSuscripcion;
  estado: EstadoFondoSuscripcion;
  plazoMeses: number;
  tasaObjetivo: Prisma.Decimal;
  fichaPublica: {
    publicado: boolean;
    montoMinimo: Prisma.Decimal;
    moneda: MonedaSuscripcion;
    rentabilidadObjetivoPct: Prisma.Decimal;
    plazoMeses: number;
    frecuenciaPagos: string | null;
    resumenCorto: string | null;
  } | null;
  cuentasBancarias: CuentaBancariaFondoDb[];
  ultimoValorCuota: Prisma.Decimal | null;
}

export interface ParticipeSuscripcionDb {
  id: string;
  usuarioId: string | null;
  tipoPersona: "NATURAL" | "JURIDICA";
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
}

export interface FichaClienteSuscripcionDb {
  id: string;
  usuarioId: string;
  estadoAlta: string;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
  direccionCompleta: string | null;
  origenFondos: string | null;
  esPep: boolean;
}

export interface FirmaDocumentoDb {
  id: string;
  solicitudId: string;
  tipo: TipoDocumentoSuscripcion;
  proveedor: ProveedorFirmaTipo;
  referenciaExterna: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  ruta: string;
  hashSha256: string;
  firmanteNombre: string;
  firmanteDocumentoEnmascarado: string;
  firmadoEn: Date;
  ipAddress: string | null;
  createdAt: Date;
}

export interface SolicitudConRelacionesDb {
  id: string;
  usuarioId: string;
  participeId: string;
  fondoId: string;
  monto: Prisma.Decimal;
  moneda: MonedaSuscripcion;
  estado: EstadoSolicitudSuscripcion;
  cuentaDestinoFondoId: string | null;
  codigoReferenciaAporte: string;
  firmadoEn: Date | null;
  confirmadoPorId: string | null;
  confirmadoPorCorreo: string | null;
  confirmadoEn: Date | null;
  suscripcionCreadaId: string | null;
  aporteCreadoId: string | null;
  observacionBackoffice: string | null;
  createdAt: Date;
  updatedAt: Date;
  usuario: {
    id: string;
    name: string;
    email: string;
    fichaCliente: FichaClienteSuscripcionDb | null;
  };
  participe: ParticipeSuscripcionDb;
  fondo: {
    id: string;
    codigo: string;
    nombre: string;
    moneda: MonedaSuscripcion;
    tipoRenta: TipoRentaSuscripcion;
    estado: EstadoFondoSuscripcion;
    plazoMeses: number;
    tasaObjetivo: Prisma.Decimal;
    fichaPublica: {
      publicado: boolean;
      montoMinimo: Prisma.Decimal;
      moneda: MonedaSuscripcion;
      rentabilidadObjetivoPct: Prisma.Decimal;
      plazoMeses: number;
      frecuenciaPagos: string | null;
    } | null;
    cuentasBancarias: CuentaBancariaFondoDb[];
    ultimoValorCuota: Prisma.Decimal | null;
  };
  cuentaDestinoFondo: CuentaBancariaFondoDb | null;
  documentosFirmados: FirmaDocumentoDb[];
}

export interface EntradaAuditoriaSuscripcion {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

export interface RepositorioSuscripcionTx {
  crearSolicitud(datos: {
    usuarioId: string;
    participeId: string;
    fondoId: string;
    monto: Prisma.Decimal;
    moneda: MonedaSuscripcion;
    cuentaDestinoFondoId: string;
    codigoReferenciaAporte: string;
  }): Promise<SolicitudConRelacionesDb>;
  buscarSolicitudPorId(solicitudId: string): Promise<SolicitudConRelacionesDb | null>;
  registrarFirmaDocumentosYAvanzar(datos: {
    solicitudId: string;
    firmadoEn: Date;
    documentos: {
      tipo: TipoDocumentoSuscripcion;
      proveedor: ProveedorFirmaTipo;
      referenciaExterna: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      firmanteNombre: string;
      firmanteDocumentoEnmascarado: string;
      firmadoEn: Date;
      ipAddress: string | null;
    }[];
  }): Promise<boolean>;
  buscarUltimoValorCuota(fondoId: string): Promise<Prisma.Decimal | null>;
  confirmarAporteAtomico(datos: {
    solicitudId: string;
    participeId: string;
    fondoId: string;
    moneda: MonedaSuscripcion;
    monto: Prisma.Decimal;
    fechaAporte: Date;
    valorCuotaUsado: Prisma.Decimal;
    cuotasEmitidas: Prisma.Decimal;
    confirmadoPorId: string;
    confirmadoPorCorreo: string;
    confirmadoEn: Date;
    observacionBackoffice: string | null;
  }): Promise<{ suscripcionId: string; aporteId: string } | null>;
  actualizarEstadoSolicitud(datos: {
    solicitudId: string;
    estadosEsperados: EstadoSolicitudSuscripcion[];
    nuevoEstado: "OBSERVADA" | "ANULADA";
    observacionBackoffice: string;
  }): Promise<boolean>;
  registrarAuditoria(entrada: EntradaAuditoriaSuscripcion): Promise<void>;
}

export interface RepositorioSuscripcion extends RepositorioSuscripcionTx {
  buscarParticipePorUsuarioId(usuarioId: string): Promise<ParticipeSuscripcionDb | null>;
  buscarFichaClientePorUsuarioId(usuarioId: string): Promise<FichaClienteSuscripcionDb | null>;
  buscarFondoPorCodigo(codigo: string): Promise<FondoDisponibleDb | null>;
  listarFondosAbiertosPublicados(): Promise<FondoDisponibleDb[]>;
  listarSolicitudesPorUsuario(usuarioId: string): Promise<SolicitudConRelacionesDb[]>;
  listarSolicitudesPorFondos(filtros: {
    fondosIds?: string[];
    estado?: EstadoSolicitudSuscripcion;
    fondoId?: string;
  }): Promise<SolicitudConRelacionesDb[]>;
  contarSolicitudesPorEstado(
    fondosIds?: string[],
  ): Promise<Record<EstadoSolicitudSuscripcion, number>>;
  listarFondosPermitidosResumen(
    fondosIds?: string[],
  ): Promise<{ id: string; codigo: string; nombre: string; moneda: MonedaSuscripcion }[]>;
  buscarDocumentoFirmadoPorId(
    documentoId: string,
  ): Promise<
    (FirmaDocumentoDb & { solicitud: { id: string; usuarioId: string; fondoId: string } }) | null
  >;
  enTransaccion<T>(fn: (tx: RepositorioSuscripcionTx) => Promise<T>): Promise<T>;
}

// === DTOs serializables hacia componentes cliente / API ===

export interface FirmaDocumentoDTO {
  id: string;
  tipo: TipoDocumentoSuscripcion;
  proveedor: ProveedorFirmaTipo;
  referenciaExterna: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  hashSha256: string;
  firmanteNombre: string;
  firmanteDocumentoEnmascarado: string;
  firmadoEnIso: string;
}

export interface FondoDisponibleDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaSuscripcion;
  tipoRenta: TipoRentaSuscripcion;
  estado: EstadoFondoSuscripcion;
  plazoMeses: number;
  rentabilidadObjetivoPct: string;
  montoMinimo: string;
  frecuenciaPagos: string | null;
  resumenCorto: string | null;
  cuentaDestino: {
    id: string;
    banco: string;
    moneda: MonedaSuscripcion;
    numeroEnmascarado: string;
  } | null;
  ultimoValorCuota: string | null;
}

export interface SolicitudSuscripcionDTO {
  id: string;
  estado: EstadoSolicitudSuscripcion;
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  fondoTipoRenta: TipoRentaSuscripcion;
  fondoEstado: EstadoFondoSuscripcion;
  fondoPlazoMeses: number;
  fondoTasaObjetivoPct: string;
  monto: string;
  moneda: MonedaSuscripcion;
  codigoReferenciaAporte: string;
  cuentaDestino: {
    id: string;
    banco: string;
    moneda: MonedaSuscripcion;
    numeroEnmascarado: string;
  } | null;
  firmanteNombre: string;
  firmanteDocumentoEnmascarado: string;
  firmanteCorreo: string;
  firmadoEnIso: string | null;
  confirmadoPorCorreo: string | null;
  confirmadoEnIso: string | null;
  suscripcionCreadaId: string | null;
  aporteCreadoId: string | null;
  observacionBackoffice: string | null;
  ultimoValorCuotaFondo: string | null;
  documentosFirmados: FirmaDocumentoDTO[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface DetalleSolicitudInversionistaDTO extends SolicitudSuscripcionDTO {
  documentosGenerados: DocumentoSuscripcionGenerado[];
}

export interface ResumenPortalSuscripcionDTO {
  habilitado: boolean;
  motivoBloqueo: "ALTA_PENDIENTE" | "PARTICIPE_NO_VINCULADO" | null;
  estadoAlta: string | null;
  proveedorFirmaActivo: ProveedorFirmaTipo;
  fondosDisponibles: FondoDisponibleDTO[];
  solicitudes: SolicitudSuscripcionDTO[];
}

export interface BandejaSuscripcionesBackofficeDTO {
  solicitudes: SolicitudSuscripcionDTO[];
  conteos: Record<EstadoSolicitudSuscripcion, number>;
  fondos: { id: string; codigo: string; nombre: string; moneda: MonedaSuscripcion }[];
}

export interface ResultadoDescargaDocumentoSuscripcion {
  documentoId: string;
  solicitudId: string;
  nombreArchivo: string;
  mimeType: string;
  buffer: Buffer;
  hashSha256: string;
}
