import { Prisma } from "@prisma/client";
import {
  ErrorAbonos,
  TASA_RETENCION_IR_DEFECTO,
  TASA_RETENCION_IR_MAX,
  TASA_RETENCION_IR_MIN,
  type MonedaCodigo,
  type TipoCuentaBancariaCodigo,
} from "./types";

const PATRON_FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_DECIMAL = /^\d+(?:\.\d{1,4})?$/;
const PATRON_CUENTA = /^[0-9][0-9\s-]{5,34}$/;

const BANCOS_SUGERIDOS = new Set([
  "Interbank",
  "BCP",
  "BBVA",
  "Scotiabank",
  "BanBif",
  "Banco Pichincha",
]);

export function listarBancosSugeridos(): readonly string[] {
  return Array.from(BANCOS_SUGERIDOS);
}

export function esMonedaCodigo(valor: unknown): valor is MonedaCodigo {
  return valor === "PEN" || valor === "USD";
}

export function esTipoCuentaBancaria(valor: unknown): valor is TipoCuentaBancariaCodigo {
  return valor === "CORRIENTE" || valor === "AHORROS" || valor === "CCI";
}

export function parsearFechaUtc(valor: string, nombreCampo = "fecha"): Date {
  const limpio = valor.trim();
  const match = limpio.match(PATRON_FECHA_ISO);
  if (!match) {
    throw new ErrorAbonos(
      `Ingresa una ${nombreCampo} válida en formato AAAA-MM-DD.`,
      "FECHA_INVALIDA",
      400,
    );
  }
  const anio = Number.parseInt(match[1] ?? "0", 10);
  const mes = Number.parseInt(match[2] ?? "0", 10);
  const dia = Number.parseInt(match[3] ?? "0", 10);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia, 0, 0, 0, 0));

  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    throw new ErrorAbonos(`La ${nombreCampo} ingresada no existe.`, "FECHA_INVALIDA", 400);
  }
  return fecha;
}

export function validarTasaRetencionIr(valorCrudo: string | null | undefined): Prisma.Decimal {
  const texto = (valorCrudo ?? "").trim() || TASA_RETENCION_IR_DEFECTO;
  if (!PATRON_DECIMAL.test(texto)) {
    throw new ErrorAbonos(
      "Ingresa una tasa de retención IR válida entre 0 % y 30 % (por ejemplo, 5.00).",
      "TASA_IR_INVALIDA",
      400,
    );
  }
  const tasa = new Prisma.Decimal(texto).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const min = new Prisma.Decimal(TASA_RETENCION_IR_MIN);
  const max = new Prisma.Decimal(TASA_RETENCION_IR_MAX);

  if (tasa.lt(min) || tasa.gt(max)) {
    throw new ErrorAbonos(
      `La tasa de retención IR debe estar entre ${TASA_RETENCION_IR_MIN} % y ${TASA_RETENCION_IR_MAX} %.`,
      "TASA_IR_INVALIDA",
      400,
    );
  }
  return tasa;
}

export function validarConceptoCorrida(conceptoCrudo: string): string {
  const limpio = conceptoCrudo.trim().replace(/\s+/g, " ");
  if (limpio.length < 3 || limpio.length > 140) {
    throw new ErrorAbonos(
      "Ingresa un concepto entre 3 y 140 caracteres para la corrida de pagos.",
      "CONCEPTO_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarMotivoManual(motivoCrudo: string): string {
  const limpio = motivoCrudo.trim().replace(/\s+/g, " ");
  if (limpio.length < 3 || limpio.length > 300) {
    throw new ErrorAbonos(
      "Indica un motivo de entre 3 y 300 caracteres para pasar el abono a pago manual.",
      "MOTIVO_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarMotivoAnulacion(motivoCrudo: string): string {
  const limpio = motivoCrudo.trim().replace(/\s+/g, " ");
  if (limpio.length < 3 || limpio.length > 300) {
    throw new ErrorAbonos(
      "Indica un motivo de entre 3 y 300 caracteres para anular la corrida.",
      "MOTIVO_INVALIDO",
      400,
    );
  }
  return limpio;
}

export interface CuentaAbonoValidada {
  bancoAbono: string;
  tipoCuentaAbono: TipoCuentaBancariaCodigo;
  monedaCuentaAbono: MonedaCodigo;
  numeroCuentaAbono: string;
}

export function validarCuentaAbonoParticipe(entrada: {
  bancoAbono?: unknown;
  tipoCuentaAbono?: unknown;
  monedaCuentaAbono?: unknown;
  numeroCuentaAbono?: unknown;
}): CuentaAbonoValidada {
  const bancoAbono =
    typeof entrada.bancoAbono === "string" ? entrada.bancoAbono.trim().replace(/\s+/g, " ") : "";
  if (bancoAbono.length < 2 || bancoAbono.length > 60) {
    throw new ErrorAbonos(
      "Ingresa el nombre del banco de destino (entre 2 y 60 caracteres).",
      "BANCO_INVALIDO",
      400,
    );
  }

  if (!esTipoCuentaBancaria(entrada.tipoCuentaAbono)) {
    throw new ErrorAbonos(
      "Selecciona un tipo de cuenta válido: corriente, ahorros o CCI.",
      "TIPO_CUENTA_INVALIDO",
      400,
    );
  }

  if (!esMonedaCodigo(entrada.monedaCuentaAbono)) {
    throw new ErrorAbonos(
      "Selecciona una moneda válida para la cuenta: PEN o USD.",
      "MONEDA_INVALIDA",
      400,
    );
  }

  const numeroCrudo =
    typeof entrada.numeroCuentaAbono === "string" ? entrada.numeroCuentaAbono.trim() : "";
  if (!PATRON_CUENTA.test(numeroCrudo)) {
    throw new ErrorAbonos(
      "Ingresa un número de cuenta o CCI válido (solo dígitos, espacios o guiones).",
      "NUMERO_CUENTA_INVALIDO",
      400,
    );
  }

  const soloDigitos = numeroCrudo.replace(/[^0-9]/g, "");
  if (entrada.tipoCuentaAbono === "CCI" && soloDigitos.length !== 20) {
    throw new ErrorAbonos("Un número CCI debe tener exactamente 20 dígitos.", "CCI_INVALIDO", 400);
  }
  if (soloDigitos.length < 6 || soloDigitos.length > 24) {
    throw new ErrorAbonos(
      "El número de cuenta debe contener entre 6 y 24 dígitos.",
      "NUMERO_CUENTA_INVALIDO",
      400,
    );
  }

  return {
    bancoAbono,
    tipoCuentaAbono: entrada.tipoCuentaAbono,
    monedaCuentaAbono: entrada.monedaCuentaAbono,
    numeroCuentaAbono: numeroCrudo.replace(/\s+/g, " "),
  };
}

export function formatearFechaIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}
