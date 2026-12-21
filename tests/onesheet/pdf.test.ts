import fs from "node:fs";
import { chromium } from "playwright-core";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { renderizarHtmlPdfOneSheet } from "../../src/components/onesheet/html-pdf";
import {
  calcularIndicadoresAutomaticosFondo,
  crearIndicadoresPorDefecto,
  type DatosOneSheet,
} from "../../src/lib/onesheet";
import { generarPdfOneSheet, resolverExecutablePathPdf } from "../../src/server/onesheet/pdf";

const D = (v: string) => new Prisma.Decimal(v);
const F = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function crearDatosMuestra(): DatosOneSheet {
  const automaticos = calcularIndicadoresAutomaticosFondo({
    mes: "2026-11",
    moneda: "PEN",
    valoresCuota: [
      { fecha: F("2026-10-31"), valor: D("112.00000000"), moneda: "PEN" },
      { fecha: F("2026-11-30"), valor: D("113.28000000"), moneda: "PEN" },
    ],
    suscripciones: [{ participeId: "p1", cuotas: D("10000.00000000"), moneda: "PEN" }],
    abonos: [
      {
        fechaProgramada: F("2026-11-20"),
        fechaPagada: F("2026-11-20"),
        tipo: "INTERES",
        moneda: "PEN",
        monto: D("12500.00"),
        estado: "PAGADO",
      },
    ],
    operaciones: [
      {
        id: "op-1",
        nombre: "Préstamo Textil Valle Sur",
        tipo: "PRESTAMO",
        estado: "VIGENTE",
        monto: D("700000.00"),
        moneda: "PEN",
      },
      {
        id: "op-2",
        nombre: "Agroindustria Mantaro",
        tipo: "PRESTAMO",
        estado: "VIGENTE",
        monto: D("432800.00"),
        moneda: "PEN",
      },
    ],
  });

  return {
    reporteId: "rep-smoke",
    mes: "2026-11",
    estado: "PUBLICADO",
    resumenEjecutivo: "Resumen de prueba <script>alert(1)</script> con respaldo real.",
    publicadoEn: F("2026-12-05"),
    publicadoPorCorreo: "admin@ejemplo.pe",
    fondo: {
      id: "f1",
      codigo: "FND-AND-01",
      nombre: "Fondo Andino Renta Fija I",
      moneda: "PEN",
      tipoRenta: "FIJA",
      estado: "ACTIVO",
      plazoMeses: 36,
      tasaObjetivo: D("14.50"),
      fechaInicio: F("2025-01-15"),
    },
    editables: crearIndicadoresPorDefecto("PEN"),
    automaticos,
    miInversion: null,
  };
}

const tieneChromium = (() => {
  try {
    const ruta = resolverExecutablePathPdf() ?? chromium.executablePath();
    return fs.existsSync(ruta);
  } catch {
    return false;
  }
})();

describe("generación HTML y PDF del One Sheet", () => {
  it("resuelve PDF_CHROMIUM_PATH solo cuando tiene contenido no vacío", () => {
    expect(resolverExecutablePathPdf(undefined)).toBeUndefined();
    expect(resolverExecutablePathPdf("")).toBeUndefined();
    expect(resolverExecutablePathPdf("   ")).toBeUndefined();
    expect(resolverExecutablePathPdf("  /usr/bin/chromium  ")).toBe("/usr/bin/chromium");
  });

  it("renderiza HTML autocontenido con tokens, logo/fuentes embebidas y escape XSS", () => {
    const html = renderizarHtmlPdfOneSheet(crearDatosMuestra());

    expect(html).toContain('data-theme="light"');
    expect(html).toContain("--color-navy:");
    expect(html).toContain("data:image/svg+xml;base64,");
    expect(html).toContain("data:font/ttf;base64,");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("S/ 1,132,800.00");
    expect(html).toContain("Préstamo Textil Valle Sur");
  });

  it.skipIf(!tieneChromium)(
    "genera un PDF real válido que comienza con %PDF-",
    async () => {
      const buffer = await generarPdfOneSheet(crearDatosMuestra());
      expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(buffer.byteLength).toBeGreaterThan(10_000);
    },
    30_000,
  );
});
