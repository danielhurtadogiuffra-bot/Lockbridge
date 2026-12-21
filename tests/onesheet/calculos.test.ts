import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  calcularIndicadoresAutomaticosFondo,
  formatearFechaDocumento,
  formatearFechaInterfaz,
  formatearMesLargo,
  formatearMoneda,
  formatearPorcentaje,
  serializarIndicadoresAutomaticos,
} from "../../src/lib/onesheet";

const D = (v: string) => new Prisma.Decimal(v);
const F = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("cálculos automáticos y formato del One Sheet", () => {
  it("calcula patrimonio, valor cuota, variación, partícipes, abonos del mes y composición con precisión Decimal", () => {
    const resultado = calcularIndicadoresAutomaticosFondo({
      mes: "2026-11",
      moneda: "PEN",
      valoresCuota: [
        { fecha: F("2026-09-30"), valor: D("100.00000000"), moneda: "PEN" },
        { fecha: F("2026-10-31"), valor: D("102.00000000"), moneda: "PEN" },
        { fecha: F("2026-11-30"), valor: D("104.55000000"), moneda: "PEN" },
        { fecha: F("2026-12-31"), valor: D("110.00000000"), moneda: "PEN" },
      ],
      suscripciones: [
        { participeId: "p1", cuotas: D("1000.00000000"), moneda: "PEN" },
        { participeId: "p1", cuotas: D("500.00000000"), moneda: "PEN" },
        { participeId: "p2", cuotas: D("500.00000000"), moneda: "PEN" },
        { participeId: "p3", cuotas: D("0.00000000"), moneda: "PEN" },
      ],
      abonos: [
        {
          fechaProgramada: F("2026-11-15"),
          fechaPagada: F("2026-11-15"),
          tipo: "INTERES",
          moneda: "PEN",
          monto: D("1200.10"),
          estado: "PAGADO",
        },
        {
          fechaProgramada: F("2026-10-31"),
          fechaPagada: F("2026-11-02"),
          tipo: "DIVIDENDO",
          moneda: "PEN",
          monto: D("800.20"),
          estado: "PAGADO",
        },
        {
          fechaProgramada: F("2026-11-28"),
          fechaPagada: null,
          tipo: "INTERES",
          moneda: "PEN",
          monto: D("500.55"),
          estado: "PROGRAMADO",
        },
        {
          fechaProgramada: F("2026-11-20"),
          fechaPagada: null,
          tipo: "INTERES",
          moneda: "PEN",
          monto: D("999.00"),
          estado: "ANULADO",
        },
        {
          fechaProgramada: F("2026-12-15"),
          fechaPagada: null,
          tipo: "CAPITAL",
          moneda: "PEN",
          monto: D("4000.00"),
          estado: "PROGRAMADO",
        },
      ],
      operaciones: [
        {
          id: "op-1",
          nombre: "Operación Alfa",
          tipo: "PRESTAMO",
          estado: "VIGENTE",
          monto: D("600000.00"),
          moneda: "PEN",
        },
        {
          id: "op-2",
          nombre: "Operación Beta",
          tipo: "TITULIZACION_FIJA",
          estado: "VIGENTE",
          monto: D("400000.00"),
          moneda: "PEN",
        },
      ],
    });

    expect(resultado.cuotasVigentes.toFixed(2)).toBe("2000.00");
    expect(resultado.valorCuotaMes?.toFixed(4)).toBe("104.5500");
    expect(resultado.valorCuotaAnterior?.toFixed(4)).toBe("102.0000");
    expect(resultado.variacionMensualPorcentaje?.toFixed(2)).toBe("2.50");
    expect(resultado.rendimientoAcumuladoPorcentaje?.toFixed(2)).toBe("4.55");
    expect(resultado.patrimonioTotal.monto.toFixed(2)).toBe("209100.00");
    expect(resultado.patrimonioTotal.moneda).toBe("PEN");
    expect(resultado.numeroParticipes).toBe(2);
    expect(resultado.abonosPagadosMes.monto.toFixed(2)).toBe("2000.30");
    expect(resultado.cantidadAbonosPagadosMes).toBe(2);
    expect(resultado.abonosProgramadosMes.monto.toFixed(2)).toBe("500.55");
    expect(resultado.cantidadAbonosProgramadosMes).toBe(1);
    expect(resultado.montoOperacionesTotal.monto.toFixed(2)).toBe("1000000.00");
    expect(resultado.composicionPorOperacion.map((o) => o.porcentaje.toFixed(2))).toEqual([
      "60.00",
      "40.00",
    ]);

    const serializado = serializarIndicadoresAutomaticos(resultado);
    expect(serializado.patrimonioTotal.monto).toBe("209100.00");
    expect(serializado.valorCuotaMes).toBe("104.5500");
    expect(serializado.fechaCorte).toBe("2026-11-30T00:00:00.000Z");
  });

  it("maneja fondos sin valores cuota, sin suscripciones ni operaciones", () => {
    const vacio = calcularIndicadoresAutomaticosFondo({
      mes: "2026-11",
      moneda: "USD",
      valoresCuota: [],
      suscripciones: [],
      abonos: [],
      operaciones: [],
    });

    expect(vacio.valorCuotaMes).toBeNull();
    expect(vacio.variacionMensualPorcentaje).toBeNull();
    expect(vacio.patrimonioTotal.monto.toFixed(2)).toBe("0.00");
    expect(vacio.numeroParticipes).toBe(0);
    expect(vacio.composicionPorOperacion).toEqual([]);
  });

  it("rechaza monedas incompatibles", () => {
    expect(() =>
      calcularIndicadoresAutomaticosFondo({
        mes: "2026-11",
        moneda: "PEN",
        valoresCuota: [{ fecha: F("2026-11-30"), valor: D("100"), moneda: "USD" }],
        suscripciones: [],
        abonos: [],
        operaciones: [],
      }),
    ).toThrow(/Moneda incompatible/);
  });

  it("formatea moneda, porcentajes y fechas en español de Perú", () => {
    expect(formatearMoneda("1250000.5", "PEN")).toBe("S/ 1,250,000.50");
    expect(formatearMoneda(D("75000"), "USD")).toBe("US$ 75,000.00");
    expect(formatearMoneda("-1250.25", "USD")).toBe("-US$ 1,250.25");
    expect(formatearPorcentaje("2.5", 2, true)).toBe("+2.50 %");
    expect(formatearPorcentaje("55", 1)).toBe("55.0 %");
    expect(formatearMesLargo("2026-11")).toBe("Noviembre 2026");
    expect(formatearFechaInterfaz(F("2026-12-15"))).toBe("15 dic 2026");
    expect(formatearFechaDocumento(F("2026-12-15"))).toBe("15 de diciembre de 2026");
  });
});
