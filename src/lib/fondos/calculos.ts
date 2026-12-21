import { Prisma } from "@prisma/client";
import type {
  AbonoCalculoInput,
  AporteMontoInput,
  ComposicionPorFondoItem,
  ComposicionPorTipoRentaItem,
  Decimal,
  ImporteMonetario,
  MonedaCodigo,
  OpcionesConversion,
  PosicionFondoInput,
  PuntoSerieMensual,
  SuscripcionHistoriaInput,
  TipoRentaCodigo,
  UtilidadDevengadaInput,
} from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

function redondearMonto(valor: Decimal): Decimal {
  return valor.toDecimalPlaces(2, MODO_REDONDEO);
}

function redondearCuotas(valor: Decimal): Decimal {
  return valor.toDecimalPlaces(8, MODO_REDONDEO);
}

function redondearPorcentaje(valor: Decimal, total: Decimal): Decimal {
  if (total.isZero()) {
    return redondearMonto(CERO);
  }
  return redondearMonto(valor.mul(CIEN).div(total));
}

function validarMoneda(actual: MonedaCodigo, esperada: MonedaCodigo, contexto: string): void {
  if (actual !== esperada) {
    throw new Error(
      `Moneda incompatible en ${contexto}: se esperaba ${esperada} y llegó ${actual}.`,
    );
  }
}

export function valorActualSuscripcion(
  cuotas: Decimal,
  valorCuotaVigente: Decimal,
  moneda: MonedaCodigo,
): ImporteMonetario {
  if (cuotas.isNegative()) {
    throw new Error("Las cuotas no pueden ser negativas.");
  }
  if (valorCuotaVigente.isNegative()) {
    throw new Error("El valor cuota no puede ser negativo.");
  }

  return {
    monto: redondearMonto(cuotas.mul(valorCuotaVigente)),
    moneda,
  };
}

export function calcularAportado(
  aportes: readonly AporteMontoInput[],
  moneda: MonedaCodigo,
  hastaFecha?: Date,
): ImporteMonetario {
  const limite = hastaFecha?.getTime();
  let total = CERO;

  for (const aporte of aportes) {
    validarMoneda(aporte.moneda, moneda, "calcularAportado");
    if (limite === undefined || aporte.fecha.getTime() <= limite) {
      total = total.add(aporte.monto);
    }
  }

  return {
    monto: redondearMonto(total),
    moneda,
  };
}

export function calcularUtilidadCobrada(
  abonos: readonly AbonoCalculoInput[],
  moneda: MonedaCodigo,
): ImporteMonetario {
  let total = CERO;

  for (const abono of abonos) {
    validarMoneda(abono.moneda, moneda, "calcularUtilidadCobrada");
    if (abono.estado === "PAGADO" && (abono.tipo === "INTERES" || abono.tipo === "DIVIDENDO")) {
      total = total.add(abono.monto);
    }
  }

  return {
    monto: redondearMonto(total),
    moneda,
  };
}

export function calcularCapitalDevuelto(
  abonos: readonly AbonoCalculoInput[],
  moneda: MonedaCodigo,
): ImporteMonetario {
  let total = CERO;

  for (const abono of abonos) {
    validarMoneda(abono.moneda, moneda, "calcularCapitalDevuelto");
    if (abono.estado === "PAGADO" && abono.tipo === "CAPITAL") {
      total = total.add(abono.monto);
    }
  }

  return {
    monto: redondearMonto(total),
    moneda,
  };
}

export function calcularUtilidadDevengada({
  valorActual,
  aportado,
  capitalDevuelto,
}: UtilidadDevengadaInput): ImporteMonetario {
  const moneda = valorActual.moneda;
  validarMoneda(aportado.moneda, moneda, "calcularUtilidadDevengada (aportado)");
  validarMoneda(capitalDevuelto.moneda, moneda, "calcularUtilidadDevengada (capitalDevuelto)");

  const capitalPendiente = aportado.monto.sub(capitalDevuelto.monto);
  return {
    monto: redondearMonto(valorActual.monto.sub(capitalPendiente)),
    moneda,
  };
}

export function obtenerProximoAbono<
  T extends Pick<AbonoCalculoInput, "estado" | "fechaProgramada">,
>(abonos: readonly T[], fechaReferencia?: Date): T | null {
  const referencia = fechaReferencia?.getTime();

  const programados = abonos
    .filter(
      (abono) =>
        abono.estado === "PROGRAMADO" &&
        (referencia === undefined || abono.fechaProgramada.getTime() >= referencia),
    )
    .sort((a, b) => a.fechaProgramada.getTime() - b.fechaProgramada.getTime());

  return programados[0] ?? null;
}

export function convertirMoneda(
  importe: ImporteMonetario,
  monedaDestino: MonedaCodigo,
  tipoCambioUsdPen?: Decimal,
): ImporteMonetario {
  if (importe.moneda === monedaDestino) {
    return {
      monto: redondearMonto(importe.monto),
      moneda: monedaDestino,
    };
  }

  if (!tipoCambioUsdPen || tipoCambioUsdPen.lte(CERO)) {
    throw new Error(
      `Se requiere un tipoCambioUsdPen mayor que 0 para convertir de ${importe.moneda} a ${monedaDestino}.`,
    );
  }

  const convertido =
    importe.moneda === "USD"
      ? importe.monto.mul(tipoCambioUsdPen)
      : importe.monto.div(tipoCambioUsdPen);

  return {
    monto: redondearMonto(convertido),
    moneda: monedaDestino,
  };
}

export function calcularComposicionPorFondo(
  posiciones: readonly PosicionFondoInput[],
  opciones: OpcionesConversion,
): ComposicionPorFondoItem[] {
  const acumulado = new Map<string, { fondoNombre: string; valor: Decimal }>();
  let total = CERO;

  for (const posicion of posiciones) {
    const convertido = convertirMoneda(
      posicion.valorActual,
      opciones.monedaBase,
      opciones.tipoCambioUsdPen,
    );
    const existente = acumulado.get(posicion.fondoId);
    if (existente) {
      existente.valor = existente.valor.add(convertido.monto);
    } else {
      acumulado.set(posicion.fondoId, {
        fondoNombre: posicion.fondoNombre,
        valor: convertido.monto,
      });
    }
    total = total.add(convertido.monto);
  }

  return Array.from(acumulado.entries())
    .map(([fondoId, datos]) => {
      const valor = redondearMonto(datos.valor);
      return {
        fondoId,
        fondoNombre: datos.fondoNombre,
        valor,
        moneda: opciones.monedaBase,
        porcentaje: redondearPorcentaje(valor, total),
      };
    })
    .sort((a, b) => {
      const diff = b.valor.cmp(a.valor);
      return diff !== 0 ? diff : a.fondoNombre.localeCompare(b.fondoNombre, "es-PE");
    });
}

export function calcularComposicionPorTipoRenta(
  posiciones: readonly PosicionFondoInput[],
  opciones: OpcionesConversion,
): ComposicionPorTipoRentaItem[] {
  const totales = new Map<TipoRentaCodigo, Decimal>([
    ["FIJA", CERO],
    ["VARIABLE", CERO],
  ]);
  let total = CERO;

  for (const posicion of posiciones) {
    const convertido = convertirMoneda(
      posicion.valorActual,
      opciones.monedaBase,
      opciones.tipoCambioUsdPen,
    );
    const actual = totales.get(posicion.tipoRenta) ?? CERO;
    totales.set(posicion.tipoRenta, actual.add(convertido.monto));
    total = total.add(convertido.monto);
  }

  const orden: readonly TipoRentaCodigo[] = ["FIJA", "VARIABLE"];
  return orden.map((tipoRenta) => {
    const valor = redondearMonto(totales.get(tipoRenta) ?? CERO);
    return {
      tipoRenta,
      valor,
      moneda: opciones.monedaBase,
      porcentaje: redondearPorcentaje(valor, total),
    };
  });
}

export function calcularSerieMensualValor(
  suscripcionesConHistoria: readonly SuscripcionHistoriaInput[],
  fechasCorte: readonly Date[],
  opciones: OpcionesConversion,
): PuntoSerieMensual[] {
  const fechasOrdenadas = [...fechasCorte].sort((a, b) => a.getTime() - b.getTime());

  const historiasPreparadas = suscripcionesConHistoria.map((suscripcion) => {
    for (const aporte of suscripcion.aportes) {
      validarMoneda(
        aporte.moneda,
        suscripcion.moneda,
        `calcularSerieMensualValor (aporte de ${suscripcion.suscripcionId})`,
      );
    }
    for (const vc of suscripcion.valoresCuota) {
      validarMoneda(
        vc.moneda,
        suscripcion.moneda,
        `calcularSerieMensualValor (valorCuota de ${suscripcion.fondoId})`,
      );
    }

    return {
      suscripcionId: suscripcion.suscripcionId,
      fondoId: suscripcion.fondoId,
      moneda: suscripcion.moneda,
      aportes: [...suscripcion.aportes].sort((a, b) => a.fecha.getTime() - b.fecha.getTime()),
      valoresCuota: [...suscripcion.valoresCuota].sort(
        (a, b) => a.fecha.getTime() - b.fecha.getTime(),
      ),
    };
  });

  return fechasOrdenadas.map((fechaCorte) => {
    const corteMs = fechaCorte.getTime();
    let valorCartera = CERO;
    let aportadoAcumulado = CERO;

    for (const historia of historiasPreparadas) {
      let cuotasVigentes = CERO;
      let aportadoSusc = CERO;

      for (const aporte of historia.aportes) {
        if (aporte.fecha.getTime() <= corteMs) {
          cuotasVigentes = cuotasVigentes.add(aporte.cuotasEmitidas);
          aportadoSusc = aportadoSusc.add(aporte.monto);
        }
      }

      cuotasVigentes = redondearCuotas(cuotasVigentes);
      aportadoSusc = redondearMonto(aportadoSusc);

      if (aportadoSusc.gt(CERO)) {
        const aportadoConvertido = convertirMoneda(
          { monto: aportadoSusc, moneda: historia.moneda },
          opciones.monedaBase,
          opciones.tipoCambioUsdPen,
        );
        aportadoAcumulado = aportadoAcumulado.add(aportadoConvertido.monto);
      }

      if (cuotasVigentes.gt(CERO)) {
        let ultimoValorCuota: Decimal | null = null;
        for (const vc of historia.valoresCuota) {
          if (vc.fecha.getTime() <= corteMs) {
            ultimoValorCuota = vc.valor;
          } else {
            break;
          }
        }

        if (!ultimoValorCuota) {
          throw new Error(
            `No existe valor cuota para el fondo ${historia.fondoId} al ${fechaCorte.toISOString().slice(0, 10)}.`,
          );
        }

        const valorEnMonedaFondo = valorActualSuscripcion(
          cuotasVigentes,
          ultimoValorCuota,
          historia.moneda,
        );
        const valorConvertido = convertirMoneda(
          valorEnMonedaFondo,
          opciones.monedaBase,
          opciones.tipoCambioUsdPen,
        );
        valorCartera = valorCartera.add(valorConvertido.monto);
      }
    }

    return {
      fecha: fechaCorte,
      valorCartera: redondearMonto(valorCartera),
      aportadoAcumulado: redondearMonto(aportadoAcumulado),
      moneda: opciones.monedaBase,
    };
  });
}
