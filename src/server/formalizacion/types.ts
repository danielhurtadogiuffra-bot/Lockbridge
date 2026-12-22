import type { Prisma } from "@prisma/client";
import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type {
  EstadoItemFormalizacionCodigo,
  MonedaFormalizacion,
  ProgresoFormalizacion,
  TipoOperacionFormalizacionCodigo,
  ViaFormalizacionCodigo,
} from "../../lib/formalizacion";

export interface FondoFormalizacionDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaFormalizacion;
  estado: string;
  totalOperaciones: number;
  enFormalizacion: number;
  desembolsadas: number;
}

export interface CuentaBancariaFondoDTO {
  id: string;
  fondoId: string;
  banco: string;
  moneda: MonedaFormalizacion;
  numeroEnmascarado: string;
}

export interface DocumentoFormalizacionRegistro {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  ruta: string;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  createdAt: Date;
}

export interface DocumentoFormalizacionDTO {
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

export interface ItemFormalizacionRegistro {
  id: string;
  operacionId: string;
  orden: number;
  nombre: string;
  firmantes: string;
  via: ViaFormalizacionCodigo;
  esOpcional: boolean;
  estado: EstadoItemFormalizacionCodigo;
  documentoId: string | null;
  notas: string | null;
  actualizadoPorId: string | null;
  actualizadoPorCorreo: string | null;
  createdAt: Date;
  updatedAt: Date;
  documento: DocumentoFormalizacionRegistro | null;
}

export interface ItemFormalizacionDTO {
  id: string;
  operacionId: string;
  orden: number;
  nombre: string;
  firmantes: string;
  via: ViaFormalizacionCodigo;
  esOpcional: boolean;
  estado: EstadoItemFormalizacionCodigo;
  documentoId: string | null;
  notas: string | null;
  actualizadoPorCorreo: string | null;
  updatedAt: string;
  documento: DocumentoFormalizacionDTO | null;
}

export interface ExpedienteFormalizacionRegistro {
  id: string;
  operacionId: string;
  notariaNombre: string | null;
  citaNotariaFecha: Date | null;
  citaNotariaFirmantes: string | null;
  citaNotariaNotas: string | null;
  actualizadoPorId: string | null;
  actualizadoPorCorreo: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExpedienteFormalizacionDTO {
  notariaNombre: string | null;
  citaNotariaFecha: string | null;
  citaNotariaFirmantes: string | null;
  citaNotariaNotas: string | null;
  actualizadoPorCorreo: string | null;
  updatedAt: string;
}

export interface DesembolsoRegistro {
  id: string;
  operacionId: string;
  cuentaFondoId: string;
  fecha: Date;
  monto: Prisma.Decimal;
  moneda: MonedaFormalizacion;
  referenciaBancaria: string | null;
  notas: string | null;
  registradoPorId: string;
  registradoPorCorreo: string;
  createdAt: Date;
  cuentaFondo: CuentaBancariaFondoDTO;
}

export interface DesembolsoDTO {
  id: string;
  operacionId: string;
  cuentaFondoId: string;
  cuentaFondo: CuentaBancariaFondoDTO;
  fecha: string;
  monto: string;
  moneda: MonedaFormalizacion;
  referenciaBancaria: string | null;
  notas: string | null;
  registradoPorCorreo: string;
  createdAt: string;
}

export interface ActaResumenFormalizacionDTO {
  id: string;
  codigoActa: string;
  resultado: "APROBADO" | "APROBADO_CON_CONDICIONES" | "RECHAZADO";
  condiciones: string | null;
  emitidaEn: string;
}

export interface OperacionFormalizacionRegistro {
  id: string;
  fondoId: string | null;
  fondo: {
    id: string;
    codigo: string;
    nombre: string;
    moneda: MonedaFormalizacion;
  } | null;
  nombre: string;
  tipo: TipoOperacionFormalizacionCodigo;
  monto: Prisma.Decimal;
  moneda: MonedaFormalizacion;
  estado: string;
  etapa: string;
  proximaAccion: string | null;
  originadorNombre: string | null;
  itemsFormalizacion: ItemFormalizacionRegistro[];
  expedienteFormalizacion: ExpedienteFormalizacionRegistro | null;
  desembolso: DesembolsoRegistro | null;
  actaVigente: {
    id: string;
    codigoActa: string;
    resultado: "APROBADO" | "APROBADO_CON_CONDICIONES" | "RECHAZADO";
    condiciones: string | null;
    emitidaEn: Date;
  } | null;
}

export interface OperacionResumenFormalizacionDTO {
  id: string;
  fondoId: string;
  nombre: string;
  tipo: TipoOperacionFormalizacionCodigo;
  monto: string;
  moneda: MonedaFormalizacion;
  estado: string;
  etapa: string;
  proximaAccion: string | null;
  originadorNombre: string | null;
  itemsCompletos: number;
  itemsTotal: number;
  todosCompletos: boolean;
  desembolsado: boolean;
  citaNotariaFecha: string | null;
}

export interface VistaFormalizacionOperacionDTO {
  operacion: {
    id: string;
    fondoId: string | null;
    fondoCodigo: string | null;
    fondoNombre: string | null;
    nombre: string;
    tipo: TipoOperacionFormalizacionCodigo;
    monto: string;
    moneda: MonedaFormalizacion;
    estado: string;
    etapa: string;
    proximaAccion: string | null;
    originadorNombre: string | null;
  };
  descripcionTipo: string;
  puedeEditarPorRol: boolean;
  habilitadaParaEditar: boolean;
  puedeEditar: boolean;
  motivoSoloLectura: string | null;
  alertaCambioTipo: string | null;
  estadoSupervision: string | null;
  progreso: ProgresoFormalizacion;
  items: ItemFormalizacionDTO[];
  expediente: ExpedienteFormalizacionDTO | null;
  desembolso: DesembolsoDTO | null;
  cuentasFondo: CuentaBancariaFondoDTO[];
  actaVigente: ActaResumenFormalizacionDTO | null;
}

export interface PanelFormalizacionDTO {
  usuario: {
    id: string;
    nombre: string;
    email: string;
    rol: string;
    soloLectura: boolean;
  };
  fondos: FondoFormalizacionDTO[];
  fondoActivoId: string | null;
  operacionesFondo: OperacionResumenFormalizacionDTO[];
  operacionActivaId: string | null;
  vistaActiva: VistaFormalizacionOperacionDTO | null;
}

export interface RegistroAuditoriaFormalizacion {
  actorId: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface EntradaActualizarItem {
  estado?: unknown;
  via?: unknown;
  firmantes?: unknown;
  notas?: unknown;
  ipAddress?: string | null;
}

export interface EntradaSubirDocumentoItem {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer | Uint8Array;
  ipAddress?: string | null;
}

export interface EntradaCitaNotaria {
  notariaNombre: unknown;
  citaNotariaFecha: unknown;
  citaNotariaFirmantes: unknown;
  citaNotariaNotas?: unknown;
  ipAddress?: string | null;
}

export interface EntradaRegistrarDesembolso {
  cuentaFondoId: unknown;
  fecha: unknown;
  monto: unknown;
  moneda: unknown;
  referenciaBancaria?: unknown;
  notas?: unknown;
  ipAddress?: string | null;
}

export interface ItemParaInicializar {
  orden: number;
  nombre: string;
  firmantes: string;
  via: ViaFormalizacionCodigo;
  esOpcional: boolean;
  estado: EstadoItemFormalizacionCodigo;
}

export interface RepositorioFormalizacion {
  listarFondos(fondosIds?: readonly string[]): Promise<FondoFormalizacionDTO[]>;
  listarOperacionesPorFondo(fondoId: string): Promise<OperacionFormalizacionRegistro[]>;
  obtenerOperacionPorId(operacionId: string): Promise<OperacionFormalizacionRegistro | null>;
  obtenerItemConOperacion(itemId: string): Promise<{
    item: ItemFormalizacionRegistro;
    operacion: OperacionFormalizacionRegistro;
  } | null>;
  inicializarChecklistSiVacio(
    operacionId: string,
    items: readonly ItemParaInicializar[],
  ): Promise<void>;
  reemplazarChecklistSiSinAvance(
    operacionId: string,
    items: readonly ItemParaInicializar[],
  ): Promise<void>;
  actualizarItem(
    params: {
      itemId: string;
      estado: EstadoItemFormalizacionCodigo;
      via: ViaFormalizacionCodigo;
      firmantes: string;
      notas: string | null;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<void>;
  adjuntarDocumentoItem(
    params: {
      itemId: string;
      fondoId: string;
      codigoDocumento: string;
      nombreDocumento: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      subidoPorId: string;
      subidoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<DocumentoFormalizacionRegistro>;
  obtenerDocumentoFormalizacion(documentoId: string): Promise<{
    documento: DocumentoFormalizacionRegistro;
    operacionId: string;
  } | null>;
  listarCuentasPorFondo(fondoId: string): Promise<CuentaBancariaFondoDTO[]>;
  obtenerCuentaFondoPorId(cuentaId: string): Promise<CuentaBancariaFondoDTO | null>;
  guardarCitaNotaria(
    params: {
      operacionId: string;
      notariaNombre: string;
      citaNotariaFecha: Date;
      citaNotariaFirmantes: string;
      citaNotariaNotas: string | null;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<void>;
  registrarDesembolso(
    params: {
      operacionId: string;
      fondoId: string;
      cuentaFondoId: string;
      fecha: Date;
      monto: Prisma.Decimal;
      moneda: MonedaFormalizacion;
      referenciaBancaria: string | null;
      notas: string | null;
      registradoPorId: string;
      registradoPorCorreo: string;
      ahora: Date;
      proximaAccion: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<DesembolsoRegistro>;
  registrarAuditoria(auditoria: RegistroAuditoriaFormalizacion): Promise<void>;
}

export interface DependenciasFormalizacion {
  repositorio: RepositorioFormalizacion;
  almacenamiento: AlmacenamientoArchivos;
  ahora?: () => Date;
}
