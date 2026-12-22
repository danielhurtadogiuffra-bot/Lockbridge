import type { Prisma } from "@prisma/client";
import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { ApiBancaria, FormatoPagosMasivos } from "../../integrations/banco";
import type { RepositorioApiBancaria } from "./api-bancaria";
import type {
  EstadoCorridaPagosCodigo,
  EstadoItemCorridaCodigo,
  MonedaCodigo,
  TipoAbonoCodigo,
  TipoCuentaBancariaCodigo,
} from "../../lib/abonos";

export interface FondoAbonosDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
}

export interface ParticipeCuentaDTO {
  id: string;
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancariaCodigo | null;
  monedaCuentaAbono: MonedaCodigo | null;
  numeroCuentaAbono: string | null;
  cuentaEnmascarada: string | null;
  fondosIds: string[];
  tieneAbonosProgramados: boolean;
}

export interface AbonoElegibleDTO {
  abonoId: string;
  suscripcionId: string;
  fondoId: string;
  participeId: string;
  participeNombre: string;
  participeDocumento: string;
  tipoAbono: TipoAbonoCodigo;
  fechaProgramada: Date;
  moneda: MonedaCodigo;
  aporte: Prisma.Decimal;
  rendimientoBruto: Prisma.Decimal;
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancariaCodigo | null;
  monedaCuentaAbono: MonedaCodigo | null;
  numeroCuentaAbono: string | null;
  cuentaEnmascarada: string | null;
}

export interface PreviewItemCorridaDTO {
  abonoId: string;
  participeId: string;
  participeNombre: string;
  participeDocumento: string;
  tipoAbono: TipoAbonoCodigo;
  moneda: MonedaCodigo;
  aporte: string;
  rendimientoBruto: string;
  retencionIr: string;
  netoAPagar: string;
  cuentaEnmascarada: string | null;
  bancoDestino: string | null;
  tipoCuentaDestino: TipoCuentaBancariaCodigo | null;
  monedaCuentaDestino: MonedaCodigo | null;
  cuentaLista: boolean;
  motivoCuenta: string | null;
}

export interface PreviewCorridaDTO {
  fondo: FondoAbonosDTO;
  fechaPago: string;
  tasaRetencionIr: string;
  moneda: MonedaCodigo;
  items: PreviewItemCorridaDTO[];
  totalBruto: string;
  totalRetencionIr: string;
  totalNeto: string;
  cantidadSinCuentaValida: number;
}

export interface GrupoVencimientoDTO {
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  moneda: MonedaCodigo;
  fechaProgramada: string;
  cantidadAbonos: number;
  cantidadParticipes: number;
  totalBruto: string;
  cantidadSinCuenta: number;
}

export interface ItemCorridaDTO {
  id: string;
  corridaId: string;
  abonoId: string;
  participeId: string;
  participeNombre: string;
  participeDocumento: string;
  tipoAbono: TipoAbonoCodigo;
  moneda: MonedaCodigo;
  aporte: Prisma.Decimal;
  rendimientoBruto: Prisma.Decimal;
  retencionIr: Prisma.Decimal;
  netoAPagar: Prisma.Decimal;
  bancoDestino: string | null;
  tipoCuentaDestino: TipoCuentaBancariaCodigo | null;
  monedaCuentaDestino: MonedaCodigo | null;
  cuentaDestinoNumero: string | null;
  cuentaDestinoEnmascarada: string | null;
  estado: EstadoItemCorridaCodigo;
  motivoManual: string | null;
  marcadoManualPorId: string | null;
  marcadoManualEn: Date | null;
  fechaPagada: Date | null;
  pagadoPorId: string | null;
  pagadoEn: Date | null;
}

export interface CorridaPagosResumenDTO {
  id: string;
  fondoId: string;
  fondo: FondoAbonosDTO;
  fechaPago: Date;
  concepto: string;
  moneda: MonedaCodigo;
  tasaRetencionIr: Prisma.Decimal;
  estado: EstadoCorridaPagosCodigo;
  totalBruto: Prisma.Decimal;
  totalRetencionIr: Prisma.Decimal;
  totalNeto: Prisma.Decimal;
  cantidadItems: number;
  cantidadBanco: number;
  cantidadManuales: number;
  bancoFormato: string;
  preparadoPorId: string;
  preparadoPorCorreo: string;
  preparadoPorNombre: string;
  aprobadoPorId: string | null;
  aprobadoPorCorreo: string | null;
  aprobadoPorNombre: string | null;
  aprobadoEn: Date | null;
  archivoClave: string | null;
  archivoNombre: string | null;
  archivoMimeType: string | null;
  archivoHashSha256: string | null;
  archivoTamanoBytes: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CorridaPagosDetalleDTO extends CorridaPagosResumenDTO {
  items: ItemCorridaDTO[];
}

export interface EventoAuditoriaAbonosInput {
  actorId: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

export interface DatosCrearCorrida {
  fondoId: string;
  fechaPago: Date;
  concepto: string;
  moneda: MonedaCodigo;
  tasaRetencionIr: Prisma.Decimal;
  totalBruto: Prisma.Decimal;
  totalRetencionIr: Prisma.Decimal;
  totalNeto: Prisma.Decimal;
  cantidadItems: number;
  cantidadBanco: number;
  cantidadManuales: number;
  bancoFormato: string;
  preparadoPorId: string;
  preparadoPorCorreo: string;
  items: {
    abonoId: string;
    participeId: string;
    moneda: MonedaCodigo;
    aporte: Prisma.Decimal;
    rendimientoBruto: Prisma.Decimal;
    retencionIr: Prisma.Decimal;
    netoAPagar: Prisma.Decimal;
    bancoDestino: string | null;
    tipoCuentaDestino: TipoCuentaBancariaCodigo | null;
    monedaCuentaDestino: MonedaCodigo | null;
    cuentaDestinoNumero: string | null;
    cuentaDestinoEnmascarada: string | null;
  }[];
}

export interface DatosAprobarCorrida {
  corridaId: string;
  aprobadoPorId: string;
  aprobadoPorCorreo: string;
  aprobadoEn: Date;
  cantidadBanco: number;
  cantidadManuales: number;
  bancoFormato: string;
  archivoClave: string | null;
  archivoNombre: string | null;
  archivoMimeType: string | null;
  archivoHashSha256: string | null;
  archivoTamanoBytes: number | null;
  itemIdsBanco: string[];
}

export interface RepositorioAbonos {
  listarFondos(fondosIds?: readonly string[]): Promise<FondoAbonosDTO[]>;
  obtenerFondo(fondoId: string): Promise<FondoAbonosDTO | null>;
  listarCorridas(fondosIds?: readonly string[]): Promise<CorridaPagosResumenDTO[]>;
  obtenerCorrida(corridaId: string): Promise<CorridaPagosDetalleDTO | null>;
  listarGruposVencimiento(fondosIds?: readonly string[]): Promise<GrupoVencimientoDTO[]>;
  listarAbonosElegibles(fondoId: string, fechaPago: Date): Promise<AbonoElegibleDTO[]>;
  listarParticipesCuentas(fondosIds?: readonly string[]): Promise<ParticipeCuentaDTO[]>;
  obtenerParticipeCuentas(participeId: string): Promise<ParticipeCuentaDTO | null>;
  crearCorrida(
    datos: DatosCrearCorrida,
    auditoria: Omit<EventoAuditoriaAbonosInput, "entityId">,
  ): Promise<CorridaPagosDetalleDTO>;
  aprobarCorrida(
    datos: DatosAprobarCorrida,
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO>;
  anularCorrida(
    corridaId: string,
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO>;
  marcarItemManual(
    params: {
      corridaId: string;
      itemId: string;
      motivoManual: string;
      actorId: string;
      ahora: Date;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO>;
  restaurarItemABanco(
    params: {
      corridaId: string;
      itemId: string;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO>;
  marcarItemsPagados(
    params: {
      corridaId: string;
      itemIds: readonly string[];
      abonoIds: readonly string[];
      fechaPagada: Date;
      nuevoEstadoCorrida: EstadoCorridaPagosCodigo;
      actorId: string;
      ahora: Date;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO>;
  actualizarCuentaParticipe(
    params: {
      participeId: string;
      fondosIdsPermitidos?: readonly string[];
      bancoAbono: string;
      tipoCuentaAbono: TipoCuentaBancariaCodigo;
      monedaCuentaAbono: MonedaCodigo;
      numeroCuentaAbono: string;
      cuentaEnmascarada: string;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<ParticipeCuentaDTO>;
  registrarAuditoria(evento: EventoAuditoriaAbonosInput): Promise<void>;
}

export interface DependenciasAbonos {
  repositorio: RepositorioAbonos;
  almacenamiento: AlmacenamientoArchivos;
  formatoPagos: FormatoPagosMasivos;
  apiBancaria?: ApiBancaria;
  repositorioApiBancaria?: RepositorioApiBancaria;
  esFondoApiActivo?: (codigoFondo: string) => boolean;
  ahora?: () => Date;
}

export interface ResultadoDescargaArchivoCorrida {
  bytes: Buffer;
  nombreArchivo: string;
  mimeType: string;
  hashSha256: string;
}
