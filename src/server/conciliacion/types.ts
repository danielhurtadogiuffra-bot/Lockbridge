import type { Prisma } from "@prisma/client";
import type { UsuarioAcceso } from "../../lib/acceso";
import type {
  CategoriaGastoBancario,
  EstadoConciliacionMovimiento,
  MonedaConciliacion,
  TipoVinculoConciliacion,
} from "../../lib/conciliacion";
import type { RepositorioSuscripcionTx } from "../suscripcion";

export type ActorConciliacion = UsuarioAcceso;

export interface FondoResumenDb {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaConciliacion;
}

export interface CuentaBancariaDb {
  id: string;
  fondoId: string;
  banco: string;
  moneda: MonedaConciliacion;
  numeroEnmascarado: string;
  fondo: FondoResumenDb;
}

export interface MovimientoBancarioDb {
  id: string;
  cuentaId: string;
  fecha: Date;
  descripcion: string;
  referenciaBanco: string | null;
  claveDeduplicacion: string | null;
  monto: Prisma.Decimal;
  moneda: MonedaConciliacion;
  aporteId: string | null;
  abonoId: string | null;
  cuotaProyectoId: string | null;
  estadoConciliacion: EstadoConciliacionMovimiento;
  categoriaGasto: string | null;
  notaConciliacion: string | null;
  conciliadoPorId: string | null;
  conciliadoPorCorreo: string | null;
  conciliadoEn: Date | null;
  createdAt: Date;
  cuenta: CuentaBancariaDb;
  aporte: {
    id: string;
    monto: Prisma.Decimal;
    moneda: MonedaConciliacion;
    fecha: Date;
    suscripcion: {
      id: string;
      fondoId: string;
      participe: { nombre: string; documentoEnmascarado: string };
    };
  } | null;
  abono: {
    id: string;
    monto: Prisma.Decimal;
    moneda: MonedaConciliacion;
    tipo: "INTERES" | "CAPITAL" | "DIVIDENDO";
    estado: "PROGRAMADO" | "PAGADO" | "ANULADO";
    fechaProgramada: Date;
    fechaPagada: Date | null;
    suscripcion: {
      id: string;
      fondoId: string;
      participe: { nombre: string; documentoEnmascarado: string };
    };
  } | null;
  cuotaProyecto: {
    id: string;
    numero: number;
    moneda: MonedaConciliacion;
    capital: Prisma.Decimal;
    interes: Prisma.Decimal;
    montoPagado: Prisma.Decimal | null;
    fechaVencimiento: Date;
    referenciaPago: string | null;
    estado: "PENDIENTE" | "PAGADA" | "ATRASADA";
    operacion: {
      id: string;
      fondoId: string | null;
      nombre: string;
      originador: { razonSocial: string; ruc: string } | null;
    };
  } | null;
}

export interface AporteCandidatoDb {
  id: string;
  suscripcionId: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  fecha: Date;
  monto: Prisma.Decimal;
  titularNombre: string;
  documentoEnmascarado: string;
}

export interface SolicitudCandidataDb {
  id: string;
  fondoId: string;
  cuentaDestinoFondoId: string | null;
  moneda: MonedaConciliacion;
  fecha: Date;
  monto: Prisma.Decimal;
  codigoReferenciaAporte: string;
  titularNombre: string;
  documentoEnmascarado: string;
}

export interface AbonoCandidatoDb {
  id: string;
  suscripcionId: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  fechaProgramada: Date;
  fechaPagada: Date | null;
  monto: Prisma.Decimal;
  tipo: "INTERES" | "CAPITAL" | "DIVIDENDO";
  estado: "PROGRAMADO" | "PAGADO" | "ANULADO";
  titularNombre: string;
  documentoEnmascarado: string;
}

export interface CuotaCandidataDb {
  id: string;
  operacionId: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  operacionNombre: string;
  originadorRazonSocial: string | null;
  originadorRuc: string | null;
  numero: number;
  fechaVencimiento: Date;
  capital: Prisma.Decimal;
  interes: Prisma.Decimal;
  montoPagado: Prisma.Decimal | null;
  referenciaPago: string | null;
  estado: "PENDIENTE" | "PAGADA" | "ATRASADA";
}

export interface EntradaAuditoriaConciliacion {
  actorId: string | null;
  actorEmail: string | null;
  action:
    | "EXTRACTO_BANCARIO_CARGADO"
    | "MOVIMIENTO_CONCILIADO"
    | "MOVIMIENTO_CORREGIDO"
    | "MOVIMIENTO_GASTO_BANCARIO";
  entityType: "cuenta_bancaria_fondo" | "movimiento_bancario";
  entityId: string | null;
  metadata: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

export interface MovimientoParaInsertar {
  cuentaId: string;
  fecha: Date;
  descripcion: string;
  referenciaBanco: string | null;
  claveDeduplicacion: string;
  monto: Prisma.Decimal;
  moneda: MonedaConciliacion;
}

export interface AporteParaConciliarDb {
  id: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  monto: Prisma.Decimal;
  yaVinculado: boolean;
}

export interface AbonoParaConciliarDb {
  id: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  monto: Prisma.Decimal;
  estado: "PROGRAMADO" | "PAGADO" | "ANULADO";
  yaVinculado: boolean;
}

export interface CuotaParaConciliarDb {
  id: string;
  operacionId: string;
  fondoId: string | null;
  moneda: MonedaConciliacion;
  capital: Prisma.Decimal;
  interes: Prisma.Decimal;
  referenciaPago: string | null;
  estado: "PENDIENTE" | "PAGADA" | "ATRASADA";
  yaVinculado: boolean;
}

export interface SolicitudResumenParaValidarDb {
  id: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  monto: Prisma.Decimal;
  estado: string;
}

export interface RepositorioConciliacionTx {
  suscripcionTx: RepositorioSuscripcionTx;
  buscarCuentaPorId(cuentaId: string): Promise<CuentaBancariaDb | null>;
  existeExtractoConHash(cuentaId: string, hashArchivoSha256: string): Promise<boolean>;
  insertarMovimientosSinDuplicar(movimientos: readonly MovimientoParaInsertar[]): Promise<number>;
  buscarMovimientoPorId(movimientoId: string): Promise<MovimientoBancarioDb | null>;
  buscarAporteParaConciliar(aporteId: string): Promise<AporteParaConciliarDb | null>;
  buscarSolicitudParaConciliar(solicitudId: string): Promise<SolicitudResumenParaValidarDb | null>;
  buscarAbonoParaConciliar(abonoId: string): Promise<AbonoParaConciliarDb | null>;
  buscarCuotaParaConciliar(cuotaId: string): Promise<CuotaParaConciliarDb | null>;
  marcarCuotaPagada(datos: {
    cuotaId: string;
    pagadoEn: Date;
    montoPagado: Prisma.Decimal;
    referenciaPago: string | null;
    registradoPorId: string;
    registradoPorCorreo: string | null;
  }): Promise<boolean>;
  marcarMovimientoConciliado(datos: {
    movimientoId: string;
    aporteId: string | null;
    abonoId: string | null;
    cuotaProyectoId: string | null;
    notaConciliacion: string | null;
    conciliadoPorId: string;
    conciliadoPorCorreo: string | null;
    conciliadoEn: Date;
  }): Promise<boolean>;
  marcarMovimientoGastoBancario(datos: {
    movimientoId: string;
    categoriaGasto: CategoriaGastoBancario;
    notaConciliacion: string | null;
    conciliadoPorId: string;
    conciliadoPorCorreo: string | null;
    conciliadoEn: Date;
  }): Promise<boolean>;
  registrarAuditoria(entrada: EntradaAuditoriaConciliacion): Promise<void>;
}

export interface RepositorioConciliacion {
  listarFondosPermitidos(fondosIds?: readonly string[]): Promise<FondoResumenDb[]>;
  listarCuentasPorFondos(fondosIds: readonly string[]): Promise<CuentaBancariaDb[]>;
  buscarCuentaPorId(cuentaId: string): Promise<CuentaBancariaDb | null>;
  listarMovimientosPorFondos(fondosIds: readonly string[]): Promise<MovimientoBancarioDb[]>;
  listarAportesNoVinculados(fondosIds: readonly string[]): Promise<AporteCandidatoDb[]>;
  listarSolicitudesPendientesAporte(fondosIds: readonly string[]): Promise<SolicitudCandidataDb[]>;
  listarAbonosNoVinculados(fondosIds: readonly string[]): Promise<AbonoCandidatoDb[]>;
  listarCuotasNoVinculadas(fondosIds: readonly string[]): Promise<CuotaCandidataDb[]>;
  obtenerUltimasCargasPorCuenta(cuentaIds: readonly string[]): Promise<Record<string, string>>;
  enTransaccion<T>(fn: (tx: RepositorioConciliacionTx) => Promise<T>): Promise<T>;
}

export interface EntradaConciliarMovimiento {
  movimientoId: string;
  tipoVinculo: Exclude<TipoVinculoConciliacion, "GASTO_BANCARIO">;
  entidadId: string;
  esCorreccionManual?: boolean;
  nota?: unknown;
  ipAddress?: string | null;
}

export interface EntradaMarcarGastoBancario {
  movimientoId: string;
  categoriaGasto: unknown;
  nota?: unknown;
  ipAddress?: string | null;
}
