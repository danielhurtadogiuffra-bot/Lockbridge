import { describe, expect, it } from "vitest";
import {
  crearIndicadoresPorDefecto,
  validarIndicadoresOneSheet,
  validarMesOneSheet,
  validarResumenEjecutivo,
} from "../../src/lib/onesheet";

describe("validación de indicadores del One Sheet", () => {
  it("acepta una estructura válida completa y la normaliza", () => {
    const base = {
      tituloGrafico: "  Cobranzas (miles de S/)  ",
      barras: [
        { mes: " Oct ", mensual: 120, acumulado: 120 },
        { mes: "Nov", mensual: 145.5, acumulado: 265.5 },
      ],
      tituloTabla: "Ejecución de ventas",
      columnasTabla: ["Unidad", "Monto", "Estado"],
      filasEjecucion: [
        ["Departamentos", "S/ 9,870,000", "Vendido"],
        ["Total", "S/ 9,870,000", "100 %"],
      ],
      tituloAvance: "Avance del proyecto",
      indicadoresAvance: [
        { etiqueta: "Ventas", porcentaje: 62.345, subtitulo: "vendido" },
        { etiqueta: "Terreno", porcentaje: 100, subtitulo: "pagado" },
      ],
      ltvPorcentaje: 54.5,
      notaPie: "  Fuente: registros de Lockbridge Capital SAC.  ",
    };

    const validado = validarIndicadoresOneSheet(base);
    expect(validado.tituloGrafico).toBe("Cobranzas (miles de S/)");
    expect(validado.barras[0]?.mes).toBe("Oct");
    expect(validado.indicadoresAvance[0]?.porcentaje).toBe(62.35);
    expect(validado.ltvPorcentaje).toBe(54.5);
    expect(validado.notaPie).toBe("Fuente: registros de Lockbridge Capital SAC.");
  });

  it("permite ltvPorcentaje null cuando no aplica y valida la plantilla por defecto", () => {
    const pen = crearIndicadoresPorDefecto("PEN");
    expect(validarIndicadoresOneSheet(pen).ltvPorcentaje).toBeNull();

    const usd = crearIndicadoresPorDefecto("USD");
    expect(validarIndicadoresOneSheet(usd).tituloGrafico).toContain("US$");
  });

  it("rechaza formatos inválidos con mensajes claros en español", () => {
    const valido = crearIndicadoresPorDefecto("PEN");

    expect(() => validarIndicadoresOneSheet(null)).toThrow(/JSON válido/);
    expect(() => validarIndicadoresOneSheet({ ...valido, tituloGrafico: "   " })).toThrow(
      /tituloGrafico/,
    );
    expect(() => validarIndicadoresOneSheet({ ...valido, barras: [] })).toThrow(/barras/);
    expect(() =>
      validarIndicadoresOneSheet({
        ...valido,
        barras: [{ mes: "Nov", mensual: -10, acumulado: 100 }],
      }),
    ).toThrow(/negativo/);
    expect(() =>
      validarIndicadoresOneSheet({
        ...valido,
        barras: [{ mes: "Nov", mensual: Number.NaN, acumulado: 100 }],
      }),
    ).toThrow(/número válido/);
    expect(() =>
      validarIndicadoresOneSheet({
        ...valido,
        filasEjecucion: [["solo una celda"]],
      }),
    ).toThrow(/celdas/);
    expect(() =>
      validarIndicadoresOneSheet({
        ...valido,
        indicadoresAvance: [{ etiqueta: "Ventas", porcentaje: 105, subtitulo: "excedido" }],
      }),
    ).toThrow(/0 y 100/);
    expect(() =>
      validarIndicadoresOneSheet({
        ...valido,
        indicadoresAvance: [{ etiqueta: "Ventas", porcentaje: -1, subtitulo: "negativo" }],
      }),
    ).toThrow(/negativo/);
    expect(() => validarIndicadoresOneSheet({ ...valido, ltvPorcentaje: 120 })).toThrow(/0 y 100/);
    expect(() => validarIndicadoresOneSheet({ ...valido, notaPie: "" })).toThrow(/notaPie/);
  });

  it("valida mes en formato AAAA-MM y resumen ejecutivo no vacío", () => {
    expect(validarMesOneSheet(" 2026-11 ")).toBe("2026-11");
    expect(() => validarMesOneSheet("2026-13")).toThrow(/AAAA-MM/);
    expect(() => validarMesOneSheet("11-2026")).toThrow(/AAAA-MM/);
    expect(() => validarMesOneSheet("")).toThrow(/AAAA-MM/);

    expect(validarResumenEjecutivo("  Cierre estable del mes. ")).toBe("Cierre estable del mes.");
    expect(() => validarResumenEjecutivo("   ")).toThrow(/resumenEjecutivo/);
  });
});
