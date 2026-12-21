import { Prisma } from "@prisma/client";
import type { MonedaCodigo, TipoPersonaCodigo } from "../../lib/fondos/types";
import type {
  DetalleErrorFila,
  ErrorFilaImportacion,
  FilaImportacionValida,
  FondoReferencia,
  ResultadoLecturaExcel,
  ResultadoValidacion,
  TotalPorMoneda,
  VistaPreviaImportacionDTO,
} from "./types";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const TOLERANCIA_CUOTAS = new Prisma.Decimal("0.01");
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_ISO_FECHA = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/;
const REGEX_LATAM_FECHA = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const REGEX_NUMERICO_SIMPLE = /^-?\d+(?:\.\d+)?$/;
const REGEX_NUMERICO_MILES_COMA = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

function limpiarTexto(valor: unknown): string {
  if (valor === null || valor === undefined) {
    return "";
  }
  return String(valor).trim();
}

function normalizarComparable(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarDocumentoComparable(valor: string): string {
  return valor.toUpperCase().replace(/\s+/g, " ").trim();
}

function construirFechaUtc(anio: number, mes: number, dia: number): Date | null {
  if (anio < 1990 || anio > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return null;
  }
  const fecha = new Date(Date.UTC(anio, mes - 1, dia, 0, 0, 0, 0));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }
  return fecha;
}

function formatearFechaIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function parsearFecha(valor: unknown): Date | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      return null;
    }
    return construirFechaUtc(valor.getUTCFullYear(), valor.getUTCMonth() + 1, valor.getUTCDate());
  }

  if (typeof valor !== "string") {
    return null;
  }

  const texto = valor.trim();
  if (!texto || texto.startsWith("ERROR_EXCEL:")) {
    return null;
  }

  const matchIso = texto.match(REGEX_ISO_FECHA);
  if (matchIso) {
    return construirFechaUtc(Number(matchIso[1]), Number(matchIso[2]), Number(matchIso[3]));
  }

  const matchLatam = texto.match(REGEX_LATAM_FECHA);
  if (matchLatam) {
    return construirFechaUtc(Number(matchLatam[3]), Number(matchLatam[2]), Number(matchLatam[1]));
  }

  return null;
}

function parsearDecimal(valor: unknown): Prisma.Decimal | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor === "boolean") {
    return null;
  }

  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) {
      return null;
    }
    try {
      return new Prisma.Decimal(valor.toString());
    } catch {
      return null;
    }
  }

  if (typeof valor !== "string") {
    return null;
  }

  const limpio = valor.trim().replace(/\s+/g, "");
  if (!limpio || limpio.startsWith("ERROR_EXCEL:")) {
    return null;
  }

  let normalizado: string;
  if (REGEX_NUMERICO_SIMPLE.test(limpio)) {
    normalizado = limpio;
  } else if (REGEX_NUMERICO_MILES_COMA.test(limpio)) {
    normalizado = limpio.replace(/,/g, "");
  } else {
    return null;
  }

  try {
    return new Prisma.Decimal(normalizado);
  } catch {
    return null;
  }
}

function parsearMoneda(
  valor: unknown,
):
  | { estado: "OK"; moneda: MonedaCodigo }
  | { estado: "FALTANTE" }
  | { estado: "DESCONOCIDA"; raw: string } {
  const texto = limpiarTexto(valor);
  if (!texto) {
    return { estado: "FALTANTE" };
  }

  const normalizado = normalizarComparable(texto).toUpperCase();
  if (
    normalizado === "PEN" ||
    normalizado === "SOL" ||
    normalizado === "SOLES" ||
    normalizado === "S/" ||
    normalizado === "S/."
  ) {
    return { estado: "OK", moneda: "PEN" };
  }
  if (
    normalizado === "USD" ||
    normalizado === "DOLAR" ||
    normalizado === "DOLARES" ||
    normalizado === "US$" ||
    normalizado === "$"
  ) {
    return { estado: "OK", moneda: "USD" };
  }

  return { estado: "DESCONOCIDA", raw: texto };
}

function parsearTipoPersona(valor: unknown): TipoPersonaCodigo | null {
  const texto = normalizarComparable(limpiarTexto(valor));
  if (!texto) {
    return null;
  }
  if (texto === "natural" || texto === "persona natural" || texto === "pn" || texto === "n") {
    return "NATURAL";
  }
  if (texto === "juridica" || texto === "persona juridica" || texto === "pj" || texto === "j") {
    return "JURIDICA";
  }
  return null;
}

function registrarErrorFila(
  lista: ErrorFilaImportacion[],
  numeroFila: number,
  codigoFondo: string | null,
  correoParticipe: string | null,
  errores: DetalleErrorFila[],
): void {
  const primero = errores[0];
  if (!primero) {
    return;
  }
  lista.push({
    numeroFila,
    codigoFondo,
    correoParticipe,
    codigo: primero.codigo,
    motivo: errores.map((item) => item.motivo).join(" "),
    errores,
  });
}

interface IdentidadParticipeArchivo {
  numeroFila: number;
  nombreNormalizado: string;
  documentoNormalizado: string;
  tipoPersona: TipoPersonaCodigo;
}

interface ValorCuotaArchivo {
  numeroFila: number;
  valor: Prisma.Decimal;
}

/**
 * Valida las filas leídas del Excel contra la lista de fondos conocidos, usando `Prisma.Decimal`
 * para todos los cálculos monetarios y de cuotas.
 */
export function validarFilasImportacion(
  lectura: ResultadoLecturaExcel,
  fondosConocidos: readonly FondoReferencia[],
): ResultadoValidacion {
  const fondosPorCodigo = new Map<string, FondoReferencia>(
    fondosConocidos.map((fondo) => [fondo.codigo.trim().toUpperCase(), fondo]),
  );

  const filasValidas: FilaImportacionValida[] = [];
  const filasConError: ErrorFilaImportacion[] = [];
  const identidadesPorCorreo = new Map<string, IdentidadParticipeArchivo>();
  const clavesNaturales = new Map<string, FilaImportacionValida>();
  const valoresCuotaPorFondoFecha = new Map<string, ValorCuotaArchivo>();

  for (const fila of lectura.filas) {
    const errores: DetalleErrorFila[] = [];

    const codigoFondoCrudo = limpiarTexto(fila.valores.codigoFondo);
    const codigoFondoNorm = codigoFondoCrudo.toUpperCase();
    const fondo = codigoFondoNorm ? (fondosPorCodigo.get(codigoFondoNorm) ?? null) : null;
    if (!codigoFondoCrudo) {
      errores.push({
        codigo: "FONDO_INEXISTENTE",
        motivo: "Código de fondo faltante.",
      });
    } else if (!fondo) {
      errores.push({
        codigo: "FONDO_INEXISTENTE",
        motivo: `Fondo inexistente: ${codigoFondoCrudo}.`,
      });
    }

    const correoCrudo = limpiarTexto(fila.valores.correoParticipe);
    const correoNorm = correoCrudo.toLowerCase();
    if (!correoNorm || !REGEX_CORREO.test(correoNorm)) {
      errores.push({
        codigo: "CAMPO_REQUERIDO",
        motivo: "Correo del partícipe faltante o con formato inválido.",
      });
    }

    const nombreParticipe = limpiarTexto(fila.valores.nombreParticipe);
    if (!nombreParticipe) {
      errores.push({
        codigo: "CAMPO_REQUERIDO",
        motivo: "Nombre del partícipe faltante.",
      });
    }

    const tipoPersonaRaw = fila.valores.tipoPersona;
    const tipoPersona = parsearTipoPersona(tipoPersonaRaw);
    if (!limpiarTexto(tipoPersonaRaw)) {
      errores.push({
        codigo: "TIPO_PERSONA_INVALIDO",
        motivo: "Tipo de persona faltante. Debe indicar NATURAL o JURIDICA.",
      });
    } else if (!tipoPersona) {
      errores.push({
        codigo: "TIPO_PERSONA_INVALIDO",
        motivo: `Tipo de persona inválido: ${limpiarTexto(tipoPersonaRaw)}. Use NATURAL o JURIDICA.`,
      });
    }

    const documentoEnmascarado = limpiarTexto(fila.valores.documentoEnmascarado);
    if (!documentoEnmascarado) {
      errores.push({
        codigo: "CAMPO_REQUERIDO",
        motivo: "Documento enmascarado del partícipe faltante.",
      });
    }

    const fecha = parsearFecha(fila.valores.fecha);
    if (!fecha) {
      const textoFecha = limpiarTexto(fila.valores.fecha);
      errores.push({
        codigo: "FECHA_INVALIDA",
        motivo: textoFecha
          ? `Fecha inválida: ${textoFecha}. Use YYYY-MM-DD o DD/MM/YYYY.`
          : "Fecha faltante.",
      });
    }

    const resultadoMoneda = parsearMoneda(fila.valores.moneda);
    let moneda: MonedaCodigo | null = null;
    if (resultadoMoneda.estado === "FALTANTE") {
      errores.push({
        codigo: "MONEDA_FALTANTE",
        motivo: "Moneda faltante. Debe indicar PEN o USD.",
      });
    } else if (resultadoMoneda.estado === "DESCONOCIDA") {
      errores.push({
        codigo: "MONEDA_INCOMPATIBLE",
        motivo: `Moneda no reconocida: ${resultadoMoneda.raw}. Solo se admite PEN o USD.`,
      });
    } else {
      moneda = resultadoMoneda.moneda;
      if (fondo && moneda !== fondo.moneda) {
        errores.push({
          codigo: "MONEDA_INCOMPATIBLE",
          motivo: `La moneda ${moneda} no coincide con la moneda del fondo ${fondo.codigo} (${fondo.moneda}).`,
        });
      }
    }

    const montoCrudo = fila.valores.montoAporte;
    const montoParsed = parsearDecimal(montoCrudo);
    let montoAporte: Prisma.Decimal | null = null;
    if (!montoParsed) {
      errores.push({
        codigo: "MONTO_NO_NUMERICO",
        motivo: limpiarTexto(montoCrudo)
          ? `Monto no numérico: ${limpiarTexto(montoCrudo)}.`
          : "Monto de aporte faltante o no numérico.",
      });
    } else if (montoParsed.lte(CERO)) {
      errores.push({
        codigo: "MONTO_NO_NUMERICO",
        motivo: `El monto de aporte debe ser mayor que cero (${montoParsed.toString()}).`,
      });
    } else {
      montoAporte = montoParsed.toDecimalPlaces(2, MODO_REDONDEO);
    }

    const valorCuotaCrudo = fila.valores.valorCuota;
    const valorCuotaParsed = parsearDecimal(valorCuotaCrudo);
    let valorCuota: Prisma.Decimal | null = null;
    if (!valorCuotaParsed) {
      errores.push({
        codigo: "VALOR_CUOTA_INVALIDO",
        motivo: limpiarTexto(valorCuotaCrudo)
          ? `Valor cuota no numérico: ${limpiarTexto(valorCuotaCrudo)}.`
          : "Valor cuota faltante.",
      });
    } else if (valorCuotaParsed.lte(CERO)) {
      errores.push({
        codigo: "VALOR_CUOTA_INVALIDO",
        motivo: `El valor cuota debe ser mayor que cero (${valorCuotaParsed.toString()}).`,
      });
    } else {
      valorCuota = valorCuotaParsed.toDecimalPlaces(8, MODO_REDONDEO);
    }

    let cuotasEmitidas: Prisma.Decimal | null = null;
    let cuotasCalculadas = false;
    const cuotasCrudo = fila.valores.cuotasEmitidas;
    const tieneCuotas = limpiarTexto(cuotasCrudo).length > 0;

    if (montoAporte && valorCuota) {
      const cuotasEsperadas = montoAporte.div(valorCuota).toDecimalPlaces(8, MODO_REDONDEO);
      if (!tieneCuotas) {
        cuotasEmitidas = cuotasEsperadas;
        cuotasCalculadas = true;
      } else {
        const cuotasParsed = parsearDecimal(cuotasCrudo);
        if (!cuotasParsed || cuotasParsed.lte(CERO)) {
          errores.push({
            codigo: "CUOTAS_INCONSISTENTES",
            motivo: `Cuotas emitidas inválidas: ${limpiarTexto(cuotasCrudo)}.`,
          });
        } else {
          const diferencia = cuotasParsed.sub(cuotasEsperadas).abs();
          if (diferencia.gt(TOLERANCIA_CUOTAS)) {
            errores.push({
              codigo: "CUOTAS_INCONSISTENTES",
              motivo: `Las cuotas emitidas (${cuotasParsed.toFixed(8)}) no coinciden con monto / valor cuota (${cuotasEsperadas.toFixed(8)}).`,
            });
          } else {
            cuotasEmitidas = cuotasParsed.toDecimalPlaces(8, MODO_REDONDEO);
          }
        }
      }
    }

    if (
      correoNorm &&
      REGEX_CORREO.test(correoNorm) &&
      nombreParticipe &&
      tipoPersona &&
      documentoEnmascarado
    ) {
      const identidadActual: IdentidadParticipeArchivo = {
        numeroFila: fila.numeroFila,
        nombreNormalizado: normalizarComparable(nombreParticipe),
        documentoNormalizado: normalizarDocumentoComparable(documentoEnmascarado),
        tipoPersona,
      };
      const previa = identidadesPorCorreo.get(correoNorm);
      if (!previa) {
        identidadesPorCorreo.set(correoNorm, identidadActual);
      } else if (
        previa.nombreNormalizado !== identidadActual.nombreNormalizado ||
        previa.documentoNormalizado !== identidadActual.documentoNormalizado ||
        previa.tipoPersona !== identidadActual.tipoPersona
      ) {
        errores.push({
          codigo: "PARTICIPE_DUPLICADO",
          motivo: `Partícipe duplicado con datos contradictorios para ${correoNorm} respecto a la fila ${previa.numeroFila}.`,
        });
      }
    }

    if (fondo && fecha && valorCuota) {
      const fechaIso = formatearFechaIso(fecha);
      const claveVc = `${fondo.id}|${fechaIso}`;
      const vcPrevio = valoresCuotaPorFondoFecha.get(claveVc);
      if (!vcPrevio) {
        valoresCuotaPorFondoFecha.set(claveVc, { numeroFila: fila.numeroFila, valor: valorCuota });
      } else if (!vcPrevio.valor.eq(valorCuota)) {
        errores.push({
          codigo: "VALOR_CUOTA_INVALIDO",
          motivo: `Valor cuota inconsistente para ${fondo.codigo} en ${fechaIso} respecto a la fila ${vcPrevio.numeroFila} (${vcPrevio.valor.toFixed(8)} vs ${valorCuota.toFixed(8)}).`,
        });
      }
    }

    if (
      errores.length > 0 ||
      !fondo ||
      !tipoPersona ||
      !fecha ||
      !moneda ||
      !montoAporte ||
      !valorCuota ||
      !cuotasEmitidas
    ) {
      registrarErrorFila(
        filasConError,
        fila.numeroFila,
        codigoFondoNorm || null,
        correoNorm || null,
        errores,
      );
      continue;
    }

    const fechaIso = formatearFechaIso(fecha);
    const claveNatural = `${correoNorm}|${fondo.id}|${fechaIso}`;
    const duplicado = clavesNaturales.get(claveNatural);

    if (duplicado) {
      const inconsistente =
        !duplicado.montoAporte.eq(montoAporte) ||
        !duplicado.valorCuota.eq(valorCuota) ||
        !duplicado.cuotasEmitidas.eq(cuotasEmitidas) ||
        duplicado.moneda !== moneda;
      registrarErrorFila(filasConError, fila.numeroFila, fondo.codigo, correoNorm, [
        {
          codigo: "PARTICIPE_DUPLICADO",
          motivo: inconsistente
            ? `Partícipe duplicado para ${fondo.codigo} en ${fechaIso} con datos inconsistentes respecto a la fila ${duplicado.numeroFila}.`
            : `Partícipe duplicado para ${fondo.codigo} en ${fechaIso} (misma combinación repetida que en la fila ${duplicado.numeroFila}).`,
        },
      ]);
      continue;
    }

    const filaValida: FilaImportacionValida = {
      numeroFila: fila.numeroFila,
      fondoId: fondo.id,
      codigoFondo: fondo.codigo,
      nombreFondo: fondo.nombre,
      correoParticipe: correoNorm,
      nombreParticipe,
      tipoPersona,
      documentoEnmascarado,
      fecha,
      fechaIso,
      moneda,
      montoAporte,
      valorCuota,
      cuotasEmitidas,
      cuotasCalculadas,
    };

    clavesNaturales.set(claveNatural, filaValida);
    filasValidas.push(filaValida);
  }

  const totalesMoneda = new Map<MonedaCodigo, Prisma.Decimal>();
  let cuotasTotales = CERO;
  const participesUnicos = new Set<string>();
  const fondosSet = new Set<string>();

  for (const fila of filasValidas) {
    participesUnicos.add(fila.correoParticipe);
    fondosSet.add(fila.codigoFondo);
    cuotasTotales = cuotasTotales.add(fila.cuotasEmitidas);
    const acumulado = totalesMoneda.get(fila.moneda) ?? CERO;
    totalesMoneda.set(fila.moneda, acumulado.add(fila.montoAporte));
  }

  const ordenMonedas: MonedaCodigo[] = ["PEN", "USD"];
  const montoTotalPorMoneda: TotalPorMoneda[] = ordenMonedas
    .filter((mon) => totalesMoneda.has(mon))
    .map((mon) => ({
      moneda: mon,
      monto: (totalesMoneda.get(mon) ?? CERO).toDecimalPlaces(2, MODO_REDONDEO),
    }));

  return {
    filasValidas,
    filasConError,
    resumen: {
      totalFilas: lectura.filas.length,
      totalValidas: filasValidas.length,
      totalConError: filasConError.length,
      participesUnicos: participesUnicos.size,
      fondosInvolucrados: Array.from(fondosSet).sort(),
      montoTotalPorMoneda,
      cuotasTotales: cuotasTotales.toDecimalPlaces(8, MODO_REDONDEO),
      columnasFaltantes: lectura.columnasFaltantes,
    },
  };
}

export function serializarVistaPrevia(
  nombreArchivo: string,
  lectura: ResultadoLecturaExcel,
  validacion: ResultadoValidacion,
): VistaPreviaImportacionDTO {
  return {
    nombreArchivo,
    nombreHoja: lectura.nombreHoja,
    encabezadosDetectados: lectura.encabezadosDetectados,
    columnasMapeadas: lectura.columnasMapeadas,
    columnasFaltantes: lectura.columnasFaltantes,
    filasValidas: validacion.filasValidas.map((fila) => ({
      numeroFila: fila.numeroFila,
      codigoFondo: fila.codigoFondo,
      nombreFondo: fila.nombreFondo,
      correoParticipe: fila.correoParticipe,
      nombreParticipe: fila.nombreParticipe,
      tipoPersona: fila.tipoPersona,
      documentoEnmascarado: fila.documentoEnmascarado,
      fechaIso: fila.fechaIso,
      moneda: fila.moneda,
      montoAporte: fila.montoAporte.toFixed(2),
      valorCuota: fila.valorCuota.toFixed(8),
      cuotasEmitidas: fila.cuotasEmitidas.toFixed(8),
      cuotasCalculadas: fila.cuotasCalculadas,
    })),
    filasConError: validacion.filasConError,
    resumen: {
      totalFilas: validacion.resumen.totalFilas,
      totalValidas: validacion.resumen.totalValidas,
      totalConError: validacion.resumen.totalConError,
      participesUnicos: validacion.resumen.participesUnicos,
      fondosInvolucrados: validacion.resumen.fondosInvolucrados,
      montoTotalPorMoneda: validacion.resumen.montoTotalPorMoneda.map((item) => ({
        moneda: item.moneda,
        monto: item.monto.toFixed(2),
      })),
      cuotasTotales: validacion.resumen.cuotasTotales.toFixed(8),
    },
  };
}
