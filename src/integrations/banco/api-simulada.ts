import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import type {
  ApiBancaria,
  EstadoCorridaBanco,
  EstadoInstruccionBanco,
  InstruccionPagoApi,
  ResultadoConsultaEstadoApi,
  ResultadoEnvioCorridaApi,
  ResultadoInstruccionEnvio,
  SolicitudEnvioCorridaApi,
} from "./api-types";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

interface RegistroInstruccionSimulada {
  itemId: string;
  claveIdempotencia: string;
  referenciaBanco: string;
  estado: EstadoInstruccionBanco;
  fechaPagada: Date | null;
  motivoRechazo: string | null;
}

interface RegistroLoteSimulado {
  corridaId: string;
  claveIdempotencia: string;
  idLoteBanco: string;
  recibidoEn: Date;
  actualizadoEn: Date;
  instrucciones: RegistroInstruccionSimulada[];
}

function generarHashCorto(entrada: string): string {
  return createHash("sha256").update(entrada, "utf8").digest("hex").slice(0, 12);
}

function calcularEstadoLote(
  instrucciones: readonly RegistroInstruccionSimulada[],
): EstadoCorridaBanco {
  if (instrucciones.length === 0) {
    return "RECIBIDA";
  }
  const pagadas = instrucciones.filter((item) => item.estado === "PAGADO").length;
  const rechazadas = instrucciones.filter((item) => item.estado === "RECHAZADO").length;
  if (pagadas === instrucciones.length) {
    return "COMPLETADA";
  }
  if (rechazadas === instrucciones.length) {
    return "RECHAZADA";
  }
  if (pagadas > 0 || rechazadas > 0) {
    return "PARCIAL";
  }
  if (instrucciones.some((item) => item.estado === "EN_PROCESO")) {
    return "EN_PROCESO";
  }
  return "RECIBIDA";
}

function validarInstruccion(
  monedaLote: "PEN" | "USD",
  instruccion: InstruccionPagoApi,
): { ok: true; monto: Prisma.Decimal } | { ok: false; codigoError: string; error: string } {
  if (!instruccion.claveIdempotencia.trim()) {
    return {
      ok: false,
      codigoError: "CLAVE_IDEMPOTENCIA_FALTANTE",
      error: `Falta la clave de idempotencia para el ítem ${instruccion.itemId}.`,
    };
  }
  if (instruccion.moneda !== monedaLote) {
    return {
      ok: false,
      codigoError: "MONEDA_MIXTA",
      error: `No se pueden mezclar monedas en un mismo envío (${monedaLote} y ${instruccion.moneda}).`,
    };
  }
  if (instruccion.monedaCuentaDestino !== monedaLote) {
    return {
      ok: false,
      codigoError: "CUENTA_MONEDA_DISTINTA",
      error: `La cuenta destino de ${instruccion.beneficiario} está en ${instruccion.monedaCuentaDestino} y no coincide con la moneda de la corrida (${monedaLote}).`,
    };
  }
  const monto = new Prisma.Decimal(instruccion.montoNeto).toDecimalPlaces(2, MODO_REDONDEO);
  if (!monto.isFinite() || monto.lte(CERO)) {
    return {
      ok: false,
      codigoError: "MONTO_INVALIDO",
      error: `El monto neto de la instrucción ${instruccion.itemId} debe ser mayor a cero.`,
    };
  }
  if (
    !instruccion.bancoDestino.trim() ||
    !instruccion.numeroCuentaDestino.trim() ||
    !instruccion.beneficiario.trim()
  ) {
    return {
      ok: false,
      codigoError: "CUENTA_INCOMPLETA",
      error: `Faltan datos bancarios obligatorios para ${instruccion.beneficiario || instruccion.itemId}.`,
    };
  }
  return { ok: true, monto };
}

/**
 * Adaptador simulado de `ApiBancaria` para desarrollo local y pruebas automatizadas.
 * No realiza llamadas HTTP externas, respeta idempotencia por clave de corrida e ítem
 * y nunca expone números de cuenta completos en respuestas ni errores.
 */
export class ApiBancariaSimulada implements ApiBancaria {
  readonly proveedor = "simulado" as const;
  private readonly lotesPorClave = new Map<string, RegistroLoteSimulado>();
  private readonly lotesPorIdBanco = new Map<string, RegistroLoteSimulado>();
  private readonly instruccionesPorClave = new Map<string, RegistroInstruccionSimulada>();
  private readonly ahora: () => Date;

  constructor(opciones?: { ahora?: () => Date }) {
    this.ahora = opciones?.ahora ?? (() => new Date());
  }

  async enviarCorrida(solicitud: SolicitudEnvioCorridaApi): Promise<ResultadoEnvioCorridaApi> {
    if (solicitud.moneda !== "PEN" && solicitud.moneda !== "USD") {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "MONEDA_INVALIDA",
        error: "La moneda de la corrida debe ser PEN o USD.",
        reintentable: false,
      };
    }

    if (!solicitud.claveIdempotencia.trim()) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "CLAVE_IDEMPOTENCIA_FALTANTE",
        error: "Falta la clave de idempotencia de la corrida.",
        reintentable: false,
      };
    }

    if (solicitud.instrucciones.length === 0) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "LOTE_VACIO",
        error: "No hay instrucciones de pago para enviar al banco.",
        reintentable: false,
      };
    }

    if (!(solicitud.fechaPago instanceof Date) || Number.isNaN(solicitud.fechaPago.getTime())) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "FECHA_INVALIDA",
        error: "La fecha de pago de la corrida no es válida.",
        reintentable: false,
      };
    }

    const clavesEnLote = new Set<string>();
    let sumaNeto = CERO;
    for (const instruccion of solicitud.instrucciones) {
      const validacion = validarInstruccion(solicitud.moneda, instruccion);
      if (!validacion.ok) {
        return {
          ok: false,
          proveedor: this.proveedor,
          codigoError: validacion.codigoError,
          error: validacion.error,
          reintentable: false,
        };
      }
      if (clavesEnLote.has(instruccion.claveIdempotencia)) {
        return {
          ok: false,
          proveedor: this.proveedor,
          codigoError: "INSTRUCCION_DUPLICADA_EN_LOTE",
          error: `La clave de idempotencia ${instruccion.claveIdempotencia} aparece duplicada en la solicitud.`,
          reintentable: false,
        };
      }
      clavesEnLote.add(instruccion.claveIdempotencia);
      sumaNeto = sumaNeto.add(validacion.monto);
    }

    const totalDeclarado = new Prisma.Decimal(solicitud.montoTotalNeto).toDecimalPlaces(
      2,
      MODO_REDONDEO,
    );
    if (
      !totalDeclarado.isFinite() ||
      !totalDeclarado.eq(sumaNeto.toDecimalPlaces(2, MODO_REDONDEO))
    ) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "MONTO_TOTAL_NO_COINCIDE",
        error:
          "El monto total declarado de la corrida no coincide con la suma de las instrucciones.",
        reintentable: false,
      };
    }

    const loteExistente = this.lotesPorClave.get(solicitud.claveIdempotencia);
    if (loteExistente) {
      return {
        ok: true,
        proveedor: this.proveedor,
        idLoteBanco: loteExistente.idLoteBanco,
        estado: calcularEstadoLote(loteExistente.instrucciones),
        duplicado: true,
        recibidoEn: loteExistente.recibidoEn,
        instrucciones: loteExistente.instrucciones.map((item) => ({
          itemId: item.itemId,
          claveIdempotencia: item.claveIdempotencia,
          referenciaBanco: item.referenciaBanco,
          estado: item.estado,
          duplicado: true,
        })),
      };
    }

    const momento = this.ahora();
    const idLoteBanco = `sim-lote-${generarHashCorto(`${solicitud.corridaId}:${solicitud.claveIdempotencia}`)}`;
    const resultadosInstrucciones: ResultadoInstruccionEnvio[] = [];
    const registrosNuevos: RegistroInstruccionSimulada[] = [];
    let todasDuplicadas = true;

    for (const instruccion of solicitud.instrucciones) {
      const existente = this.instruccionesPorClave.get(instruccion.claveIdempotencia);
      if (existente) {
        registrosNuevos.push(existente);
        resultadosInstrucciones.push({
          itemId: existente.itemId,
          claveIdempotencia: existente.claveIdempotencia,
          referenciaBanco: existente.referenciaBanco,
          estado: existente.estado,
          duplicado: true,
        });
        continue;
      }

      todasDuplicadas = false;
      const referenciaBanco = `sim-tx-${generarHashCorto(instruccion.claveIdempotencia)}`;
      const registro: RegistroInstruccionSimulada = {
        itemId: instruccion.itemId,
        claveIdempotencia: instruccion.claveIdempotencia,
        referenciaBanco,
        estado: "RECIBIDO",
        fechaPagada: null,
        motivoRechazo: null,
      };
      this.instruccionesPorClave.set(instruccion.claveIdempotencia, registro);
      registrosNuevos.push(registro);
      resultadosInstrucciones.push({
        itemId: registro.itemId,
        claveIdempotencia: registro.claveIdempotencia,
        referenciaBanco: registro.referenciaBanco,
        estado: registro.estado,
        duplicado: false,
      });
    }

    const lote: RegistroLoteSimulado = {
      corridaId: solicitud.corridaId,
      claveIdempotencia: solicitud.claveIdempotencia,
      idLoteBanco,
      recibidoEn: momento,
      actualizadoEn: momento,
      instrucciones: registrosNuevos,
    };
    this.lotesPorClave.set(solicitud.claveIdempotencia, lote);
    this.lotesPorIdBanco.set(idLoteBanco, lote);

    return {
      ok: true,
      proveedor: this.proveedor,
      idLoteBanco,
      estado: calcularEstadoLote(registrosNuevos),
      duplicado: todasDuplicadas,
      recibidoEn: momento,
      instrucciones: resultadosInstrucciones,
    };
  }

  async consultarEstado(params: {
    corridaId: string;
    idLoteBanco: string;
  }): Promise<ResultadoConsultaEstadoApi> {
    const lote = this.lotesPorIdBanco.get(params.idLoteBanco.trim());
    if (!lote || lote.corridaId !== params.corridaId) {
      return {
        ok: false,
        proveedor: this.proveedor,
        codigoError: "LOTE_NO_ENCONTRADO",
        error: "No se encontró el lote simulado indicado para esta corrida.",
      };
    }

    return {
      ok: true,
      proveedor: this.proveedor,
      idLoteBanco: lote.idLoteBanco,
      estado: calcularEstadoLote(lote.instrucciones),
      actualizadoEn: lote.actualizadoEn,
      instrucciones: lote.instrucciones.map((item) => ({
        itemId: item.itemId,
        claveIdempotencia: item.claveIdempotencia,
        referenciaBanco: item.referenciaBanco,
        estado: item.estado,
        fechaPagada: item.fechaPagada,
        motivoRechazo: item.motivoRechazo,
      })),
    };
  }

  /**
   * Permite simular una transición de estado (pago o rechazo) en pruebas locales
   * sin realizar llamadas externas.
   */
  simularEstadoInstruccion(params: {
    idLoteBanco: string;
    claveIdempotencia: string;
    estado: EstadoInstruccionBanco;
    fechaPagada?: Date | null;
    motivoRechazo?: string | null;
  }): boolean {
    const lote = this.lotesPorIdBanco.get(params.idLoteBanco.trim());
    if (!lote) {
      return false;
    }
    const item = lote.instrucciones.find(
      (registro) => registro.claveIdempotencia === params.claveIdempotencia,
    );
    if (!item) {
      return false;
    }
    item.estado = params.estado;
    item.fechaPagada = params.fechaPagada ?? null;
    item.motivoRechazo = params.motivoRechazo ?? null;
    lote.actualizadoEn = this.ahora();
    return true;
  }
}
