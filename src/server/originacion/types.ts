import type { Prisma } from "@prisma/client";
import type { UsuarioAcceso } from "../../lib/acceso";
import type {
  BloqueSolicitudCodigo,
  ElementoBandejaRevision,
  EstadoItemSolicitudCodigo,
  EtapaOperacionCodigo,
  MonedaOriginacion,
  TipoOperacionCodigo,
} from "../../lib/originacion";
import type {
  DocumentoPublicoDTO,
  EntradaReemplazarDocumento,
  EntradaSubirDocumento,
  ResultadoDescargaDocumento,
} from "../documentos";

export type EstadoOperacionCodigo =
  "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA";

export interface FondoSidebarOriginacionDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaOriginacion;
  estado: string;
  operacionesActivas: number;
  esSinFondo?: boolean;
}

export interface UsuarioEquipoOptionDTO {
  id: string;
  nombre: string;
  email: string;
  rol: string;
}

export interface OriginadorDTO {
  id: string;
  razonSocial: string;
  ruc: string;
  contactoNombre: string;
  contactoCorreo: string;
  contactoTelefono: string | null;
}

export interface ContextoEquipoDTO {
  usuario: {
    id: string;
    nombre: string;
    email: string;
    rol: string;
    soloLectura: boolean;
  };
  fondos: FondoSidebarOriginacionDTO[];
  cantidadSinFondo: number;
  puedeVerSinFondo: boolean;
  totalBandeja: number;
  equipoUsuarios: UsuarioEquipoOptionDTO[];
  originadores: OriginadorDTO[];
}

export interface OperacionListaItemDTO {
  id: string;
  fondoId: string | null;
  fondoNombre: string | null;
  nombre: string;
  tipo: TipoOperacionCodigo;
  monto: string;
  moneda: MonedaOriginacion;
  estado: EstadoOperacionCodigo;
  etapa: EtapaOperacionCodigo;
  etapaDesde: string;
  diasEnEtapa: number | null;
  alertaRetraso: boolean;
  proximaAccion: string | null;
  originadorNombre: string | null;
  responsableId: string | null;
  responsableNombre: string | null;
  puedeEditar: boolean;
}

export interface ResumenFondoOriginacionDTO {
  fondo: {
    id: string | null;
    codigo: string;
    nombre: string;
    moneda: MonedaOriginacion | null;
    estado: string;
    esSinFondo: boolean;
  };
  puedeEditar: boolean;
  kpis: {
    totalOperaciones: number;
    cantidadProspectos: number;
    cantidadEvaluacionYComite: number;
    cantidadFormalizacion: number;
    cantidadDesembolsado: number;
    desembolsado: string;
    enFormalizacion: string;
    enEvaluacionYComite: string;
    prospectos: string;
    totalRegistrado: string;
    monedaBase: MonedaOriginacion | null;
    multimoneda: boolean;
  };
  operaciones: OperacionListaItemDTO[];
  pendientesFondo: ElementoBandejaRevision[];
}

export interface DocumentoAdjuntoDTO {
  id: string;
  fondoId: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  createdAt: string;
}

export interface ItemSolicitudDTO {
  id: string;
  operacionId: string;
  orden: number;
  bloque: BloqueSolicitudCodigo;
  item: string;
  solicitadoEn: string;
  entregadoEn: string | null;
  revisor: string;
  estado: EstadoItemSolicitudCodigo;
  observacion: string | null;
  documento: DocumentoAdjuntoDTO | null;
}

export interface ArchivoEvaluacionDTO {
  id: string;
  operacionId: string;
  categoria: string;
  subidoPor: string;
  createdAt: string;
  documento: DocumentoAdjuntoDTO;
}

export interface EventoBitacoraDTO {
  id: string;
  action: string;
  actorEmail: string | null;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface FichaOperacionDTO {
  operacion: {
    id: string;
    fondoId: string | null;
    fondoNombre: string;
    fondoCodigo: string;
    nombre: string;
    tipo: TipoOperacionCodigo;
    monto: string;
    moneda: MonedaOriginacion;
    estado: EstadoOperacionCodigo;
    etapa: EtapaOperacionCodigo;
    etapaDesde: string;
    diasEnEtapa: number | null;
    alertaRetraso: boolean;
    proximaAccion: string | null;
    garantiaResumen: string | null;
    plazoMeses: number | null;
    tasaAnual: string | null;
    tirProyecto: string | null;
    vanProyecto: string | null;
    ltv: string | null;
    coberturaDeuda: string | null;
    preventaMinima: string | null;
    ratingInterno: string | null;
    originador: OriginadorDTO | null;
    responsable: UsuarioEquipoOptionDTO | null;
    createdAt: string;
    updatedAt: string;
  };
  puedeEditar: boolean;
  navegacionFondo: {
    fondoParam: string;
    posicion: number;
    total: number;
    anteriorId: string | null;
    siguienteId: string | null;
    operaciones: OperacionListaItemDTO[];
  };
  itemsSolicitud: ItemSolicitudDTO[];
  archivosEvaluacion: ArchivoEvaluacionDTO[];
  bitacora: EventoBitacoraDTO[];
}

export interface BandejaRevisionDTO {
  total: number;
  elementos: ElementoBandejaRevision[];
}

// === Tipos internos de persistencia ===

export interface FondoRegistro {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaOriginacion;
  estado: string;
}

export interface DocumentoRegistro {
  id: string;
  fondoId: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  createdAt: Date;
}

export interface ItemSolicitudRegistro {
  id: string;
  operacionId: string;
  orden: number;
  bloque: BloqueSolicitudCodigo;
  item: string;
  solicitadoEn: Date;
  entregadoEn: Date | null;
  revisor: string;
  estado: EstadoItemSolicitudCodigo;
  observacion: string | null;
  documentoId: string | null;
  documento: DocumentoRegistro | null;
}

export interface ArchivoEvaluacionRegistro {
  id: string;
  operacionId: string;
  categoria: string;
  documentoId: string;
  subidoPor: string;
  createdAt: Date;
  documento: DocumentoRegistro;
}

export interface OperacionRegistro {
  id: string;
  fondoId: string | null;
  fondo: FondoRegistro | null;
  nombre: string;
  tipo: TipoOperacionCodigo;
  monto: Prisma.Decimal;
  moneda: MonedaOriginacion;
  estado: EstadoOperacionCodigo;
  originadorId: string | null;
  originador: OriginadorDTO | null;
  etapa: EtapaOperacionCodigo;
  etapaDesde: Date;
  responsableId: string | null;
  responsable: UsuarioEquipoOptionDTO | null;
  proximaAccion: string | null;
  garantiaResumen: string | null;
  plazoMeses: number | null;
  tasaAnual: Prisma.Decimal | null;
  tirProyecto: Prisma.Decimal | null;
  vanProyecto: Prisma.Decimal | null;
  ltv: Prisma.Decimal | null;
  coberturaDeuda: Prisma.Decimal | null;
  preventaMinima: Prisma.Decimal | null;
  ratingInterno: string | null;
  createdAt: Date;
  updatedAt: Date;
  itemsSolicitud: ItemSolicitudRegistro[];
  archivosEvaluacion: ArchivoEvaluacionRegistro[];
}

export interface RegistroAuditoriaOriginacion {
  actorId: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface EntradaCrearOriginador {
  razonSocial: string;
  ruc: string;
  contactoNombre: string;
  contactoCorreo: string;
  contactoTelefono?: string | null;
}

export interface EntradaCrearOperacion {
  fondoId?: string | null;
  nombre: string;
  tipo: TipoOperacionCodigo;
  monto: string | number;
  moneda: MonedaOriginacion;
  responsableId?: string | null;
  proximaAccion?: string | null;
  garantiaResumen?: string | null;
  plazoMeses?: string | number | null;
  tasaAnual?: string | number | null;
  originadorId?: string | null;
  nuevoOriginador?: EntradaCrearOriginador | null;
}

export interface EntradaActualizarResumen {
  fondoId?: string | null;
  nombre?: string;
  tipo?: TipoOperacionCodigo;
  monto?: string | number;
  moneda?: MonedaOriginacion;
  originadorId?: string | null;
  responsableId?: string | null;
  proximaAccion?: string | null;
  garantiaResumen?: string | null;
  plazoMeses?: string | number | null;
  tasaAnual?: string | number | null;
}

export interface EntradaGuardarEvaluacion {
  tirProyecto?: string | number | null;
  vanProyecto?: string | number | null;
  ltv?: string | number | null;
  coberturaDeuda?: string | number | null;
  preventaMinima?: string | number | null;
  ratingInterno?: string | null;
  proximaAccion?: string | null;
}

export interface EntradaRevisarItem {
  estado: EstadoItemSolicitudCodigo;
  observacion?: string | null;
}

export interface ArchivoSubidaInput {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}

export interface RepositorioOriginacion {
  listarFondos(fondosIds?: readonly string[]): Promise<FondoRegistro[]>;
  obtenerFondoPorId(fondoId: string): Promise<FondoRegistro | null>;
  listarUsuariosEquipo(): Promise<UsuarioEquipoOptionDTO[]>;
  obtenerUsuarioPorId(usuarioId: string): Promise<UsuarioEquipoOptionDTO | null>;
  listarOriginadores(): Promise<OriginadorDTO[]>;
  obtenerOriginadorPorId(originadorId: string): Promise<OriginadorDTO | null>;
  obtenerOriginadorPorRuc(ruc: string): Promise<OriginadorDTO | null>;
  crearOriginadorConAuditoria(
    data: Omit<OriginadorDTO, "id">,
    auditoria: Omit<RegistroAuditoriaOriginacion, "entityId">,
  ): Promise<OriginadorDTO>;
  listarOperaciones(opciones: {
    fondoId?: string | null;
    fondosIds?: readonly string[];
    incluirSinFondo?: boolean;
  }): Promise<OperacionRegistro[]>;
  obtenerOperacionPorId(operacionId: string): Promise<OperacionRegistro | null>;
  obtenerItemPorId(
    itemId: string,
  ): Promise<(ItemSolicitudRegistro & { operacion: OperacionRegistro }) | null>;
  crearItemsSolicitudSiFaltan(
    operacionId: string,
    items: readonly {
      orden: number;
      bloque: BloqueSolicitudCodigo;
      item: string;
      revisor: string;
    }[],
  ): Promise<ItemSolicitudRegistro[]>;
  crearOperacionConAuditoria(input: {
    operacion: {
      fondoId: string | null;
      nombre: string;
      tipo: TipoOperacionCodigo;
      monto: Prisma.Decimal;
      moneda: MonedaOriginacion;
      estado: EstadoOperacionCodigo;
      originadorId: string | null;
      etapa: EtapaOperacionCodigo;
      etapaDesde: Date;
      responsableId: string | null;
      proximaAccion: string | null;
      garantiaResumen: string | null;
      plazoMeses: number | null;
      tasaAnual: Prisma.Decimal | null;
    };
    nuevoOriginador?: Omit<OriginadorDTO, "id"> | null;
    items: readonly {
      orden: number;
      bloque: BloqueSolicitudCodigo;
      item: string;
      revisor: string;
    }[];
    auditoria: Omit<RegistroAuditoriaOriginacion, "entityId">;
  }): Promise<OperacionRegistro>;
  actualizarOperacionConAuditoria(
    operacionId: string,
    cambios: {
      fondoId?: string | null;
      nombre?: string;
      tipo?: TipoOperacionCodigo;
      monto?: Prisma.Decimal;
      moneda?: MonedaOriginacion;
      estado?: EstadoOperacionCodigo;
      originadorId?: string | null;
      etapa?: EtapaOperacionCodigo;
      etapaDesde?: Date;
      responsableId?: string | null;
      proximaAccion?: string | null;
      garantiaResumen?: string | null;
      plazoMeses?: number | null;
      tasaAnual?: Prisma.Decimal | null;
      tirProyecto?: Prisma.Decimal | null;
      vanProyecto?: Prisma.Decimal | null;
      ltv?: Prisma.Decimal | null;
      coberturaDeuda?: Prisma.Decimal | null;
      preventaMinima?: Prisma.Decimal | null;
      ratingInterno?: string | null;
    },
    auditorias: readonly RegistroAuditoriaOriginacion[],
  ): Promise<OperacionRegistro>;
  actualizarItemConAuditoria(
    itemId: string,
    cambios: {
      estado: EstadoItemSolicitudCodigo;
      observacion?: string | null;
      documentoId?: string | null;
      entregadoEn?: Date | null;
    },
    avanzarOperacionEtapa: {
      operacionId: string;
      etapa: EtapaOperacionCodigo;
      etapaDesde: Date;
    } | null,
    auditoria: RegistroAuditoriaOriginacion,
  ): Promise<ItemSolicitudRegistro>;
  crearArchivoEvaluacionConAuditoria(
    input: {
      operacionId: string;
      categoria: string;
      documentoId: string;
      subidoPor: string;
    },
    avanzarOperacionEtapa: {
      operacionId: string;
      etapa: EtapaOperacionCodigo;
      etapaDesde: Date;
    } | null,
    auditoria: RegistroAuditoriaOriginacion,
  ): Promise<ArchivoEvaluacionRegistro>;
  listarBitacoraOperacion(operacionId: string): Promise<EventoBitacoraDTO[]>;
}

export interface DocumentosOriginacionAdapter {
  subirDocumento(
    usuario: UsuarioAcceso | null | undefined,
    input: EntradaSubirDocumento,
  ): Promise<DocumentoPublicoDTO>;
  reemplazarDocumento(
    usuario: UsuarioAcceso | null | undefined,
    documentoId: string,
    input: EntradaReemplazarDocumento,
  ): Promise<DocumentoPublicoDTO>;
  descargarDocumento(
    usuario: UsuarioAcceso | null | undefined,
    documentoId: string,
    fondosSuscritosIds?: readonly string[],
    ipAddress?: string | null,
  ): Promise<ResultadoDescargaDocumento>;
}

export interface DependenciasOriginacion {
  repositorio: RepositorioOriginacion;
  documentos: DocumentosOriginacionAdapter;
  ahora?: () => Date;
}
