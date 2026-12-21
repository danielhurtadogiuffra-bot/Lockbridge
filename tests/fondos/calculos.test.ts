import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  calcularAportado,
  calcularCapitalDevuelto,
  calcularComposicionPorFondo,
  calcularComposicionPorTipoRenta,
  calcularSerieMensualValor,
  calcularUtilidadCobrada,
  calcularUtilidadDevengada,
  convertirMoneda,
  obtenerProximoAbono,
  valorActualSuscripcion,
  type AbonoCalculoInput,
  type AporteMontoInput,
  type PosicionFondoInput,
  type SuscripcionHistoriaInput,
} from "../../src/lib/fondos";

const D = (valor: string): Prisma.Decimal => new Prisma.Decimal(valor);
const F = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe("cálculos de dominio de fondos", () => {
  describe("valorActualSuscripcion", () => {
    it("calcula el valor con precisión Decimal y redondeo ROUND_HALF_UP a 2 decimales", () => {
      const resultado = valorActualSuscripcion(D("1234.56789012"), D("105.43219876"), "PEN");
      expect(resultado.moneda).toBe("PEN");
      expect(resultado.monto.toFixed(2)).toBe("130163.21");
    });

    it("redondea exactamente .005 hacia arriba", () => {
      const resultado = valorActualSuscripcion(D("1.00000000"), D("10.00500000"), "USD");
      expect(resultado.monto.toFixed(2)).toBe("10.01");
      expect(resultado.moneda).toBe("USD");
    });

    it("permite cero cuotas y rechaza valores negativos", () => {
      expect(valorActualSuscripcion(D("0"), D("100"), "PEN").monto.toFixed(2)).toBe("0.00");
      expect(() => valorActualSuscripcion(D("-1"), D("100"), "PEN")).toThrow(/negativas/i);
      expect(() => valorActualSuscripcion(D("1"), D("-0.01"), "PEN")).toThrow(/negativo/i);
    });
  });

  describe("calcularAportado", () => {
    const aportes: AporteMontoInput[] = [
      { fecha: F("2026-01-31"), monto: D("0.10"), moneda: "PEN" },
      { fecha: F("2026-03-31"), monto: D("0.20"), moneda: "PEN" },
      { fecha: F("2026-06-30"), monto: D("50000.00"), moneda: "PEN" },
    ];

    it("suma aportes sin errores de punto flotante", () => {
      const total = calcularAportado(aportes, "PEN");
      expect(total.moneda).toBe("PEN");
      expect(total.monto.toFixed(2)).toBe("50000.30");
    });

    it("filtra inclusivamente por hastaFecha", () => {
      const corte = calcularAportado(aportes, "PEN", F("2026-03-31"));
      expect(corte.monto.toFixed(2)).toBe("0.30");
      const vacio = calcularAportado(aportes, "PEN", F("2025-12-31"));
      expect(vacio.monto.toFixed(2)).toBe("0.00");
    });

    it("lanza error si algún aporte tiene otra moneda", () => {
      expect(() =>
        calcularAportado(
          [...aportes, { fecha: F("2026-07-01"), monto: D("10"), moneda: "USD" }],
          "PEN",
        ),
      ).toThrow(/Moneda incompatible/);
    });
  });

  describe("calcularUtilidadCobrada y calcularCapitalDevuelto", () => {
    const abonos: AbonoCalculoInput[] = [
      {
        fechaProgramada: F("2026-03-31"),
        fechaPagada: F("2026-03-31"),
        tipo: "INTERES",
        monto: D("1200.55"),
        moneda: "PEN",
        estado: "PAGADO",
      },
      {
        fechaProgramada: F("2026-06-30"),
        fechaPagada: F("2026-06-30"),
        tipo: "DIVIDENDO",
        monto: D("800.45"),
        moneda: "PEN",
        estado: "PAGADO",
      },
      {
        fechaProgramada: F("2026-06-30"),
        fechaPagada: F("2026-06-30"),
        tipo: "CAPITAL",
        monto: D("10000.00"),
        moneda: "PEN",
        estado: "PAGADO",
      },
      {
        fechaProgramada: F("2026-12-31"),
        fechaPagada: null,
        tipo: "INTERES",
        monto: D("1500.00"),
        moneda: "PEN",
        estado: "PROGRAMADO",
      },
      {
        fechaProgramada: F("2026-09-30"),
        fechaPagada: null,
        tipo: "DIVIDENDO",
        monto: D("900.00"),
        moneda: "PEN",
        estado: "ANULADO",
      },
      {
        fechaProgramada: F("2027-01-31"),
        fechaPagada: null,
        tipo: "CAPITAL",
        monto: D("5000.00"),
        moneda: "PEN",
        estado: "PROGRAMADO",
      },
    ];

    it("suma solo INTERES y DIVIDENDO en estado PAGADO excluyendo CAPITAL, PROGRAMADO y ANULADO", () => {
      const utilidad = calcularUtilidadCobrada(abonos, "PEN");
      expect(utilidad.moneda).toBe("PEN");
      expect(utilidad.monto.toFixed(2)).toBe("2001.00");
    });

    it("suma solo CAPITAL en estado PAGADO", () => {
      const capital = calcularCapitalDevuelto(abonos, "PEN");
      expect(capital.moneda).toBe("PEN");
      expect(capital.monto.toFixed(2)).toBe("10000.00");
    });

    it("lanza error ante moneda incompatible", () => {
      const mixto: AbonoCalculoInput[] = [
        ...abonos,
        {
          fechaProgramada: F("2026-08-31"),
          fechaPagada: F("2026-08-31"),
          tipo: "INTERES",
          monto: D("100.00"),
          moneda: "USD",
          estado: "PAGADO",
        },
      ];
      expect(() => calcularUtilidadCobrada(mixto, "PEN")).toThrow(/Moneda incompatible/);
      expect(() => calcularCapitalDevuelto(mixto, "PEN")).toThrow(/Moneda incompatible/);
    });
  });

  describe("calcularUtilidadDevengada", () => {
    it("calcula valorActual - (aportado - capitalDevuelto)", () => {
      const resultado = calcularUtilidadDevengada({
        valorActual: { monto: D("92000.00"), moneda: "PEN" },
        aportado: { monto: D("100000.00"), moneda: "PEN" },
        capitalDevuelto: { monto: D("15000.00"), moneda: "PEN" },
      });
      // 92000 - (100000 - 15000) = 92000 - 85000 = 7000
      expect(resultado.moneda).toBe("PEN");
      expect(resultado.monto.toFixed(2)).toBe("7000.00");
    });

    it("permite resultado devengado negativo cuando cae el valor cuota", () => {
      const resultado = calcularUtilidadDevengada({
        valorActual: { monto: D("48500.25"), moneda: "USD" },
        aportado: { monto: D("50000.00"), moneda: "USD" },
        capitalDevuelto: { monto: D("0.00"), moneda: "USD" },
      });
      expect(resultado.monto.toFixed(2)).toBe("-1499.75");
    });

    it("valida que los tres importes compartan moneda", () => {
      expect(() =>
        calcularUtilidadDevengada({
          valorActual: { monto: D("100.00"), moneda: "PEN" },
          aportado: { monto: D("100.00"), moneda: "USD" },
          capitalDevuelto: { monto: D("0.00"), moneda: "PEN" },
        }),
      ).toThrow(/Moneda incompatible/);
      expect(() =>
        calcularUtilidadDevengada({
          valorActual: { monto: D("100.00"), moneda: "PEN" },
          aportado: { monto: D("100.00"), moneda: "PEN" },
          capitalDevuelto: { monto: D("0.00"), moneda: "USD" },
        }),
      ).toThrow(/Moneda incompatible/);
    });
  });

  describe("obtenerProximoAbono", () => {
    const abonos = [
      { id: "a1", fechaProgramada: F("2026-10-31"), estado: "PAGADO" as const },
      { id: "a2", fechaProgramada: F("2027-02-28"), estado: "PROGRAMADO" as const },
      { id: "a3", fechaProgramada: F("2026-12-31"), estado: "PROGRAMADO" as const },
      { id: "a4", fechaProgramada: F("2026-11-30"), estado: "ANULADO" as const },
    ];

    it("devuelve el primer abono PROGRAMADO en orden ascendente sin mutar la entrada", () => {
      const proximo = obtenerProximoAbono(abonos);
      expect(proximo?.id).toBe("a3");
      expect(abonos[0]?.id).toBe("a1");
    });

    it("filtra por fechaReferencia y devuelve null si no hay futuros", () => {
      expect(obtenerProximoAbono(abonos, F("2027-01-01"))?.id).toBe("a2");
      expect(obtenerProximoAbono(abonos, F("2027-03-01"))).toBeNull();
    });
  });

  describe("convertirMoneda", () => {
    it("retorna el mismo importe redondeado cuando las monedas coinciden sin requerir TC", () => {
      const res = convertirMoneda({ monto: D("1234.567"), moneda: "PEN" }, "PEN");
      expect(res.moneda).toBe("PEN");
      expect(res.monto.toFixed(2)).toBe("1234.57");
    });

    it("convierte USD a PEN y PEN a USD con tipoCambioUsdPen", () => {
      const pen = convertirMoneda({ monto: D("1000.00"), moneda: "USD" }, "PEN", D("3.75"));
      expect(pen.moneda).toBe("PEN");
      expect(pen.monto.toFixed(2)).toBe("3750.00");

      const usd = convertirMoneda({ monto: D("3750.00"), moneda: "PEN" }, "USD", D("3.75"));
      expect(usd.moneda).toBe("USD");
      expect(usd.monto.toFixed(2)).toBe("1000.00");
    });

    it("lanza error claro cuando falta tipoCambioUsdPen o es menor o igual a cero", () => {
      expect(() => convertirMoneda({ monto: D("100"), moneda: "USD" }, "PEN")).toThrow(
        /tipoCambioUsdPen/,
      );
      expect(() => convertirMoneda({ monto: D("100"), moneda: "PEN" }, "USD", D("0"))).toThrow(
        /tipoCambioUsdPen/,
      );
      expect(() => convertirMoneda({ monto: D("100"), moneda: "PEN" }, "USD", D("-3.5"))).toThrow(
        /tipoCambioUsdPen/,
      );
    });
  });

  describe("composición por fondo y tipo de renta", () => {
    const posiciones: PosicionFondoInput[] = [
      {
        fondoId: "f1",
        fondoNombre: "Fondo Norte",
        tipoRenta: "FIJA",
        valorActual: { monto: D("150000.00"), moneda: "PEN" },
      },
      {
        fondoId: "f1",
        fondoNombre: "Fondo Norte",
        tipoRenta: "FIJA",
        valorActual: { monto: D("50000.00"), moneda: "PEN" },
      },
      {
        fondoId: "f2",
        fondoNombre: "Fondo Sur",
        tipoRenta: "VARIABLE",
        valorActual: { monto: D("80000.00"), moneda: "USD" },
      },
    ];

    it("agrupa por fondo convirtiendo a monedaBase y ordena descendente", () => {
      const comp = calcularComposicionPorFondo(posiciones, {
        monedaBase: "PEN",
        tipoCambioUsdPen: D("3.75"),
      });
      // f1 = 200,000 PEN; f2 = 80,000 * 3.75 = 300,000 PEN; total = 500,000 PEN
      expect(comp).toHaveLength(2);
      expect(comp[0]?.fondoId).toBe("f2");
      expect(comp[0]?.valor.toFixed(2)).toBe("300000.00");
      expect(comp[0]?.porcentaje.toFixed(2)).toBe("60.00");
      expect(comp[0]?.moneda).toBe("PEN");
      expect(comp[1]?.fondoId).toBe("f1");
      expect(comp[1]?.valor.toFixed(2)).toBe("200000.00");
      expect(comp[1]?.porcentaje.toFixed(2)).toBe("40.00");
    });

    it("agrupa por tipo de renta en FIJA y VARIABLE", () => {
      const comp = calcularComposicionPorTipoRenta(posiciones, {
        monedaBase: "USD",
        tipoCambioUsdPen: D("4.00"),
      });
      // FIJA = 200,000 / 4 = 50,000 USD (38.46%); VARIABLE = 80,000 USD (61.54%); total = 130,000 USD
      expect(comp).toHaveLength(2);
      expect(comp[0]?.tipoRenta).toBe("FIJA");
      expect(comp[0]?.valor.toFixed(2)).toBe("50000.00");
      expect(comp[0]?.porcentaje.toFixed(2)).toBe("38.46");
      expect(comp[1]?.tipoRenta).toBe("VARIABLE");
      expect(comp[1]?.valor.toFixed(2)).toBe("80000.00");
      expect(comp[1]?.porcentaje.toFixed(2)).toBe("61.54");
    });

    it("maneja listas vacías y requiere TC si hay monedas distintas", () => {
      expect(calcularComposicionPorFondo([], { monedaBase: "PEN" })).toEqual([]);
      const vaciaRenta = calcularComposicionPorTipoRenta([], { monedaBase: "USD" });
      expect(vaciaRenta.map((i) => i.porcentaje.toFixed(2))).toEqual(["0.00", "0.00"]);
      expect(() => calcularComposicionPorFondo(posiciones, { monedaBase: "PEN" })).toThrow(
        /tipoCambioUsdPen/,
      );
    });
  });

  describe("calcularSerieMensualValor", () => {
    const fechas12 = [
      F("2025-12-31"),
      F("2026-01-31"),
      F("2026-02-28"),
      F("2026-03-31"),
      F("2026-04-30"),
      F("2026-05-31"),
      F("2026-06-30"),
      F("2026-07-31"),
      F("2026-08-31"),
      F("2026-09-30"),
      F("2026-10-31"),
      F("2026-11-30"),
    ];

    const historias: SuscripcionHistoriaInput[] = [
      {
        suscripcionId: "s-pen",
        fondoId: "f-pen",
        moneda: "PEN",
        aportes: [
          {
            fecha: F("2026-03-31"),
            monto: D("50000.00"),
            moneda: "PEN",
            cuotasEmitidas: D("500.00000000"),
          },
          {
            fecha: F("2025-12-31"),
            monto: D("100000.00"),
            moneda: "PEN",
            cuotasEmitidas: D("1000.00000000"),
          },
        ],
        valoresCuota: fechas12.map((fecha, idx) => ({
          fecha,
          moneda: "PEN",
          valor: D(String(100 + idx)),
        })),
      },
      {
        suscripcionId: "s-usd",
        fondoId: "f-usd",
        moneda: "USD",
        aportes: [
          {
            fecha: F("2026-06-30"),
            monto: D("10000.00"),
            moneda: "USD",
            cuotasEmitidas: D("100.00000000"),
          },
        ],
        valoresCuota: fechas12.map((fecha, idx) => ({
          fecha,
          moneda: "USD",
          valor: D(String(100 + idx * 2)),
        })),
      },
    ];

    it("calcula 12 puntos mensuales respetando aportes y valor cuota vigentes en cada fecha", () => {
      const serie = calcularSerieMensualValor(historias, [...fechas12].reverse(), {
        monedaBase: "PEN",
        tipoCambioUsdPen: D("3.80"),
      });

      expect(serie).toHaveLength(12);
      // 2025-12-31: 1000 cuotas * 100 = 100,000 PEN
      expect(serie[0]?.fecha.toISOString().slice(0, 10)).toBe("2025-12-31");
      expect(serie[0]?.aportadoAcumulado.toFixed(2)).toBe("100000.00");
      expect(serie[0]?.valorCartera.toFixed(2)).toBe("100000.00");

      // 2026-03-31 (idx 3): 1500 cuotas * 103 = 154,500 PEN
      expect(serie[3]?.aportadoAcumulado.toFixed(2)).toBe("150000.00");
      expect(serie[3]?.valorCartera.toFixed(2)).toBe("154500.00");

      // 2026-06-30 (idx 6): PEN 1500 * 106 = 159,000 + USD 100 * 112 * 3.80 = 42,560 => 201,560
      expect(serie[6]?.aportadoAcumulado.toFixed(2)).toBe("188000.00");
      expect(serie[6]?.valorCartera.toFixed(2)).toBe("201560.00");

      // 2026-11-30 (idx 11): PEN 1500 * 111 = 166,500 + USD 100 * 122 * 3.80 = 46,360 => 212,860
      expect(serie[11]?.aportadoAcumulado.toFixed(2)).toBe("188000.00");
      expect(serie[11]?.valorCartera.toFixed(2)).toBe("212860.00");
    });

    it("lanza error si hay cuotas vigentes en una fecha sin valor cuota previo", () => {
      const sinVc: SuscripcionHistoriaInput[] = [
        {
          suscripcionId: "s1",
          fondoId: "f-sin-vc",
          moneda: "PEN",
          aportes: [
            {
              fecha: F("2025-12-31"),
              monto: D("1000.00"),
              moneda: "PEN",
              cuotasEmitidas: D("10.00000000"),
            },
          ],
          valoresCuota: [{ fecha: F("2026-01-31"), moneda: "PEN", valor: D("100.00000000") }],
        },
      ];
      expect(() =>
        calcularSerieMensualValor(sinVc, [F("2025-12-31")], { monedaBase: "PEN" }),
      ).toThrow(/No existe valor cuota/);
    });
  });
});
