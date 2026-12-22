import type { Prisma } from "@prisma/client";
import type { MonedaBanco, TipoCuentaBanco, TipoDocumentoBanco } from "./types";

export type CodigoProveedorApiBancaria = "simulado" | "bbva" | "interbank";

export type EstadoInstruccionBanco =
  "RECIBIDO" | "EN_PROCESO" | "PAGADO" | "RECHAZADO" | "DESCONOCIDO";

export type EstadoCorridaBanco = "RECIBIDA" | "EN_PROCESO" | "COMPLETADA" | "PARCIAL" | "RECHAZADA";

export interface InstruccionPagoApi {
  /** Clave única e idempotente por corrida e ítem (`${corridaId}:${itemId}`). */
  claveIdempotencia: string;
  corridaId: string;
  itemId: string;
  abonoId: string;
  referenciaExterna: string;
  beneficiario: string;
  tipoDocumento: TipoDocumentoBanco;
  documentoReferencia: string;
  bancoDestino: string;
  tipoCuentaDestino: TipoCuentaBanco;
  monedaCuentaDestino: MonedaBanco;
  numeroCuentaDestino: string;
  moneda: MonedaBanco;
  montoNeto: Prisma.Decimal;
  concepto: string;
}

export interface SolicitudEnvioCorridaApi {
  corridaId: string;
  claveIdempotencia: string;
  fondoCodigo: string;
  fondoNombre: string;
  fechaPago: Date;
  concepto: string;
  moneda: MonedaBanco;
  montoTotalNeto: Prisma.Decimal;
  instrucciones: readonly InstruccionPagoApi[];
}

export interface ResultadoInstruccionEnvio {
  itemId: string;
  claveIdempotencia: string;
  referenciaBanco: string | null;
  estado: EstadoInstruccionBanco;
  duplicado: boolean;
  mensaje?: string | null;
}

export type ResultadoEnvioCorridaApi =
  | {
      ok: true;
      proveedor: CodigoProveedorApiBancaria;
      idLoteBanco: string;
      estado: EstadoCorridaBanco;
      duplicado: boolean;
      recibidoEn: Date;
      instrucciones: ResultadoInstruccionEnvio[];
    }
  | {
      ok: false;
      proveedor: CodigoProveedorApiBancaria;
      codigoError: string;
      error: string;
      reintentable: boolean;
    };

export interface EstadoInstruccionConsultada {
  itemId?: string;
  claveIdempotencia?: string;
  referenciaBanco: string | null;
  estado: EstadoInstruccionBanco;
  fechaPagada?: Date | null;
  motivoRechazo?: string | null;
}

export type ResultadoConsultaEstadoApi =
  | {
      ok: true;
      proveedor: CodigoProveedorApiBancaria;
      idLoteBanco: string;
      estado: EstadoCorridaBanco;
      actualizadoEn: Date;
      instrucciones: EstadoInstruccionConsultada[];
    }
  | {
      ok: false;
      proveedor: CodigoProveedorApiBancaria;
      codigoError: string;
      error: string;
    };

export interface ApiBancaria {
  readonly proveedor: CodigoProveedorApiBancaria;
  enviarCorrida(solicitud: SolicitudEnvioCorridaApi): Promise<ResultadoEnvioCorridaApi>;
  consultarEstado(params: {
    corridaId: string;
    idLoteBanco: string;
  }): Promise<ResultadoConsultaEstadoApi>;
}

export class ErrorApiBancaria extends Error {
  readonly codigo: string;

  constructor(mensaje: string, codigo = "ERROR_API_BANCARIA") {
    super(mensaje);
    this.name = "ErrorApiBancaria";
    this.codigo = codigo;
  }
}

export interface ConfigFondosApiBancaria {
  todos: boolean;
  codigos: Set<string>;
}

export function resolverProveedorApiBancaria(
  env: Readonly<Record<string, string | undefined>> = process.env,
): CodigoProveedorApiBancaria {
  const valor = env.BANCO_API_PROVEEDOR?.trim().toLowerCase();
  if (valor === "bbva") {
    return "bbva";
  }
  if (valor === "interbank") {
    return "interbank";
  }
  return "simulado";
}

/**
 * Lee `BANCO_API_FONDOS_ACTIVOS`: lista separada por comas de códigos de fondo,
 * o `*` para habilitar todos. Vacío o ausente mantiene el archivo masivo del paquete 15.
 */
export function obtenerFondosActivosApiBancaria(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ConfigFondosApiBancaria {
  const crudo = env.BANCO_API_FONDOS_ACTIVOS?.trim() ?? "";
  if (!crudo) {
    return { todos: false, codigos: new Set<string>() };
  }

  const partes = crudo
    .split(",")
    .map((parte) => parte.trim().toUpperCase())
    .filter((parte) => parte.length > 0);

  if (partes.includes("*")) {
    return { todos: true, codigos: new Set<string>() };
  }

  return { todos: false, codigos: new Set<string>(partes) };
}

export function esFondoActivoApiBancaria(
  codigoFondo: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const codigoNormalizado = codigoFondo.trim().toUpperCase();
  if (!codigoNormalizado) {
    return false;
  }
  const config = obtenerFondosActivosApiBancaria(env);
  if (config.todos) {
    return true;
  }
  return config.codigos.has(codigoNormalizado);
}
