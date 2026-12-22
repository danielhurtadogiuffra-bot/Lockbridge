import {
  DIAS_AVISO_VENCIMIENTO_FICHA,
  ETIQUETA_ESTADO_ALTA,
  VIGENCIA_FICHA_MESES,
} from "./catalogos";
import type { FichaClienteDTO, PerfilInversionistaDTO, ProgresoAltaDTO } from "./types";
import { coincideTitularCuenta, obtenerNombreTitularFicha } from "./validacion";

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

const MESES_LARGOS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const MS_POR_DIA = 24 * 60 * 60 * 1000;

export function calcularVigenciaHasta(desde: Date, meses = VIGENCIA_FICHA_MESES): Date {
  const resultado = new Date(
    Date.UTC(desde.getUTCFullYear(), desde.getUTCMonth() + meses, desde.getUTCDate(), 23, 59, 59),
  );
  // Ajuste si el mes destino tiene menos días (ej. 29 feb)
  const mesEsperado = (desde.getUTCMonth() + meses) % 12;
  if (resultado.getUTCMonth() !== mesEsperado) {
    return new Date(
      Date.UTC(desde.getUTCFullYear(), desde.getUTCMonth() + meses + 1, 0, 23, 59, 59),
    );
  }
  return resultado;
}

export function formatearFechaCortaRegistro(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  const dia = String(d.getUTCDate()).padStart(2, "0");
  const mes = MESES_CORTOS[d.getUTCMonth()] ?? "ene";
  return `${dia} ${mes} ${d.getUTCFullYear()}`;
}

export function formatearFechaLargaRegistro(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  const dia = d.getUTCDate();
  const mes = MESES_LARGOS[d.getUTCMonth()] ?? "enero";
  return `${dia} de ${mes} de ${d.getUTCFullYear()}`;
}

export function enmascararDocumentoRegistro(numero: string | null | undefined): string {
  const limpio = (numero ?? "").replace(/\s+/g, "");
  if (limpio.length <= 4) {
    return limpio ? "••••" : "—";
  }
  return `••••${limpio.slice(-4)}`;
}

export function enmascararCuentaRegistro(numero: string | null | undefined): string {
  const digitos = (numero ?? "").replace(/\D/g, "");
  if (digitos.length <= 4) {
    return digitos ? "••••" : "—";
  }
  return `•••• ${digitos.slice(-4)}`;
}

export function estaFichaCompleta(ficha: FichaClienteDTO | null): boolean {
  if (!ficha) {
    return false;
  }
  const baseCompleta = Boolean(
    ficha.tipoDocumento &&
    ficha.numeroDocumento &&
    ficha.nombres &&
    ficha.apellidos &&
    ficha.telefono &&
    ficha.direccionCompleta &&
    ficha.ocupacion &&
    ficha.origenFondos &&
    ficha.vigenteHasta,
  );
  if (!baseCompleta) {
    return false;
  }
  if (ficha.tipoDocumento === "RUC" && !ficha.razonSocial) {
    return false;
  }
  if (ficha.esPep && !ficha.pepDetalle) {
    return false;
  }
  return true;
}

export function evaluarCuentaPagosCompleta(ficha: FichaClienteDTO | null): {
  completa: boolean;
  titularCoincide: boolean;
} {
  if (!ficha) {
    return { completa: false, titularCoincide: false };
  }
  const nombreTitularFicha = obtenerNombreTitularFicha(ficha);
  const titularCoincide = Boolean(
    nombreTitularFicha &&
    ficha.titularCuentaPago &&
    coincideTitularCuenta(nombreTitularFicha, ficha.titularCuentaPago),
  );
  const completa = Boolean(
    ficha.bancoPago &&
    ficha.tipoCuentaPago &&
    ficha.monedaCuentaPago &&
    ficha.numeroCuentaPago &&
    ficha.titularCuentaPago &&
    ficha.titularidadConfirmada &&
    titularCoincide,
  );
  return { completa, titularCoincide };
}

export function calcularProgresoAlta(params: {
  emailVerified: boolean;
  ficha: FichaClienteDTO | null;
  perfil: PerfilInversionistaDTO | null;
  ahora?: Date;
}): ProgresoAltaDTO {
  const ahora = params.ahora ?? new Date();
  const ficha = params.ficha;
  const estadoAlta =
    ficha?.estadoAlta ?? (params.emailVerified ? "EN_COMPLETADO" : "CORREO_PENDIENTE");

  const fichaCompleta = estaFichaCompleta(ficha);
  let diasParaVencimiento: number | null = null;
  let fichaVencida = false;
  let fichaPorVencer = false;

  if (ficha?.vigenteHasta) {
    const vence = new Date(ficha.vigenteHasta);
    if (!Number.isNaN(vence.getTime())) {
      diasParaVencimiento = Math.ceil((vence.getTime() - ahora.getTime()) / MS_POR_DIA);
      fichaVencida = diasParaVencimiento < 0;
      fichaPorVencer =
        diasParaVencimiento >= 0 && diasParaVencimiento <= DIAS_AVISO_VENCIMIENTO_FICHA;
    }
  }

  const perfilCompleto = Boolean(params.perfil);
  const cuentaEval = evaluarCuentaPagosCompleta(ficha);
  const pasos = [
    params.emailVerified,
    fichaCompleta && !fichaVencida,
    perfilCompleto,
    cuentaEval.completa,
  ];
  const pasosCompletados = pasos.filter(Boolean).length;
  const listoParaRevision = pasosCompletados === pasos.length;
  const puedeEnviarRevision =
    listoParaRevision && (estadoAlta === "EN_COMPLETADO" || estadoAlta === "OBSERVADO");

  return {
    estadoAlta,
    etiquetaEstado: ETIQUETA_ESTADO_ALTA[estadoAlta],
    correoVerificado: params.emailVerified,
    fichaCompleta,
    fichaVencida,
    fichaPorVencer,
    diasParaVencimiento,
    perfilCompleto,
    cuentaPagosCompleta: cuentaEval.completa,
    titularCuentaCoincide: cuentaEval.titularCoincide,
    listoParaRevision,
    puedeEnviarRevision,
    pasosCompletados,
    totalPasos: pasos.length,
  };
}
