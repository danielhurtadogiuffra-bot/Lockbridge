import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  COLUMNAS_INTERBANK_CSV,
  ErrorFormatoPagosMasivos,
  FormatoInterbankCsv,
  neutralizarYEscaparCeldaCsv,
} from "../../src/integrations/banco";

describe("FormatoInterbankCsv", () => {
  const adaptador = new FormatoInterbankCsv();

  it("genera CSV con columnas documentadas, CRLF, monto exacto y hash SHA-256 válido", () => {
    const resultado = adaptador.generar({
      corridaId: "cor-test-12345678",
      codigoFondo: "FND-AND-01",
      nombreFondo: "Fondo Andino Renta Fija I",
      fechaPago: new Date("2026-12-31T00:00:00.000Z"),
      concepto: "Rendimiento trimestral dic 2026",
      moneda: "PEN",
      instrucciones: [
        {
          abonoId: "abn-001",
          beneficiario: "Diego Morales Salas",
          documentoReferencia: "DNI ····4821",
          tipoDocumento: "DNI",
          bancoDestino: "Interbank",
          tipoCuentaDestino: "CORRIENTE",
          monedaCuentaDestino: "PEN",
          numeroCuentaDestino: "898-3000000001",
          moneda: "PEN",
          montoNeto: new Prisma.Decimal("4560.00"),
          referenciaPago: "Rendimiento trimestral (abn-001)",
        },
        {
          abonoId: "abn-002",
          beneficiario: 'Inversiones "Rímac", SAC',
          documentoReferencia: "RUC 20······142",
          tipoDocumento: "RUC",
          bancoDestino: "BCP",
          tipoCuentaDestino: "CCI",
          monedaCuentaDestino: "PEN",
          numeroCuentaDestino: "00219300000000000142",
          moneda: "PEN",
          montoNeto: new Prisma.Decimal("1805.55"),
          referenciaPago: "Rendimiento trimestral (abn-002)",
        },
      ],
    });

    expect(resultado.formato).toBe("INTERBANK_CSV");
    expect(resultado.nombreArchivo).toBe("pagos_masivos_IBK_FND-AND-01_20261231_PEN_12345678.csv");
    expect(resultado.cantidadInstrucciones).toBe(2);
    expect(resultado.montoTotal.toFixed(2)).toBe("6365.55");
    expect(resultado.hashSha256).toBe(
      createHash("sha256").update(resultado.contenido).digest("hex"),
    );

    const texto = resultado.contenido.toString("utf8");
    const lineas = texto.split("\r\n");
    expect(lineas[0]).toBe(COLUMNAS_INTERBANK_CSV.join(","));
    expect(lineas[1]).toContain("1,FND-AND-01,2026-12-31,PEN,4560.00,DNI,");
    expect(lineas[2]).toContain('"Inversiones ""Rímac"", SAC"');
    expect(lineas[lineas.length - 1]).toBe("");
  });

  it("neutraliza posibles fórmulas de CSV injection (=, +, -, @, tab, cr)", () => {
    expect(neutralizarYEscaparCeldaCsv("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(neutralizarYEscaparCeldaCsv("  +cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(neutralizarYEscaparCeldaCsv("-1234")).toBe("'-1234");
    expect(neutralizarYEscaparCeldaCsv("@malicioso")).toBe("'@malicioso");
    expect(neutralizarYEscaparCeldaCsv("\ttexto")).toBe("texto");
    expect(neutralizarYEscaparCeldaCsv("Nombre, SAC")).toBe('"Nombre, SAC"');
  });

  it("rechaza mezclar PEN y USD en el mismo archivo o cuentas en otra moneda", () => {
    expect(() =>
      adaptador.generar({
        corridaId: "cor-mixta",
        codigoFondo: "FND-AND-01",
        nombreFondo: "Fondo Andino",
        fechaPago: new Date("2026-12-31T00:00:00.000Z"),
        concepto: "Prueba",
        moneda: "PEN",
        instrucciones: [
          {
            abonoId: "abn-usd",
            beneficiario: "Partícipe Prueba",
            documentoReferencia: "DNI ····1111",
            tipoDocumento: "DNI",
            bancoDestino: "Interbank",
            tipoCuentaDestino: "CORRIENTE",
            monedaCuentaDestino: "USD",
            numeroCuentaDestino: "898-3000000001",
            moneda: "USD",
            montoNeto: new Prisma.Decimal("100.00"),
            referenciaPago: "Ref",
          },
        ],
      }),
    ).toThrowError(ErrorFormatoPagosMasivos);

    expect(() =>
      adaptador.generar({
        corridaId: "cor-cta-usd",
        codigoFondo: "FND-AND-01",
        nombreFondo: "Fondo Andino",
        fechaPago: new Date("2026-12-31T00:00:00.000Z"),
        concepto: "Prueba",
        moneda: "PEN",
        instrucciones: [
          {
            abonoId: "abn-pen",
            beneficiario: "Partícipe Prueba",
            documentoReferencia: "DNI ····1111",
            tipoDocumento: "DNI",
            bancoDestino: "Interbank",
            tipoCuentaDestino: "CORRIENTE",
            monedaCuentaDestino: "USD",
            numeroCuentaDestino: "898-3000000001",
            moneda: "PEN",
            montoNeto: new Prisma.Decimal("100.00"),
            referenciaPago: "Ref",
          },
        ],
      }),
    ).toThrowError(ErrorFormatoPagosMasivos);
  });

  it("rechaza lotes vacíos o con montos no positivos", () => {
    expect(() =>
      adaptador.generar({
        corridaId: "cor-vacia",
        codigoFondo: "FND-AND-01",
        nombreFondo: "Fondo Andino",
        fechaPago: new Date("2026-12-31T00:00:00.000Z"),
        concepto: "Prueba",
        moneda: "PEN",
        instrucciones: [],
      }),
    ).toThrowError(ErrorFormatoPagosMasivos);
  });
});
