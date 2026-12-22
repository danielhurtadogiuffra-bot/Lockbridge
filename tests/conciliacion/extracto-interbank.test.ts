import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  ErrorLectorExtracto,
  MAX_TAMANO_EXTRACTO_BYTES,
  leerExtractoInterbank,
  parsearMontoExtracto,
} from "../../src/integrations/banco";

async function generarXlsxBuffer(filas: (string | number | Date | null)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Movimientos");
  for (const fila of filas) {
    ws.addRow(fila);
  }
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

describe("parsearMontoExtracto", () => {
  it("convierte formatos peruanos, internacionales y negativos con precisión Decimal", () => {
    expect(parsearMontoExtracto("+ 100,000.00")?.toFixed(2)).toBe("100000.00");
    expect(parsearMontoExtracto("− 1,850.00")?.toFixed(2)).toBe("-1850.00");
    expect(parsearMontoExtracto("1.250,50")?.toFixed(2)).toBe("1250.50");
    expect(parsearMontoExtracto("(45.00)")?.toFixed(2)).toBe("-45.00");
    expect(parsearMontoExtracto("S/ 12,500.25")?.toFixed(2)).toBe("12500.25");
    expect(parsearMontoExtracto(100.1)?.toFixed(2)).toBe("100.10");
    expect(parsearMontoExtracto("abc")).toBeNull();
  });
});

describe("leerExtractoInterbank", () => {
  it("lee CSV PEN con BOM, metadatos previos, punto y coma y columna Monto con signo", async () => {
    const csv = [
      "\uFEFFInterbank Empresas;Extracto de cuenta corriente soles",
      "Cuenta;···8391;Periodo;Noviembre 2026",
      "",
      "Fecha operación;N° operación;Descripción;Moneda;Monto",
      "28/11/2026;00219344;TRANSF INTERBANCARIA LB-ANDINO-ABCD1234;PEN;+ 100,000.00",
      "25/11/2026;;ITF;S/;− 2.40",
      "20/11/2026;;COMISION MANT CTA;PEN;-15.00",
      ";;Saldo final;;99982.60",
    ].join("\r\n");

    const res = await leerExtractoInterbank({
      cuentaId: "cta-and-02",
      monedaCuenta: "PEN",
      nombreArchivo: "extracto-nov-2026.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv, "utf8"),
    });

    expect(res.formato).toBe("CSV");
    expect(res.totalFilasLeidas).toBe(3);
    expect(res.movimientos[0]?.monto.toFixed(2)).toBe("100000.00");
    expect(res.movimientos[0]?.referenciaBanco).toBe("00219344");
    expect(res.movimientos[0]?.fechaIso).toBe("2026-11-28");
    expect(res.movimientos[1]?.monto.toFixed(2)).toBe("-2.40");
    expect(res.movimientos[2]?.monto.toFixed(2)).toBe("-15.00");
    expect(res.hashArchivoSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("lee CSV USD con columnas separadas Cargo y Abono", async () => {
    const csv = [
      "Fecha,Glosa,Referencia,Moneda,Cargo,Abono",
      "2026-11-29,ABONO INVERSIONISTA DEMO,OP-991,USD,,25000.50",
      "2026-11-30,PAGO ABONO INTERES,OP-992,USD,1250.75,",
    ].join("\n");

    const res = await leerExtractoInterbank({
      cuentaId: "cta-usd-01",
      monedaCuenta: "USD",
      nombreArchivo: "interbank-usd.csv",
      buffer: Buffer.from(csv, "utf8"),
    });

    expect(res.totalFilasLeidas).toBe(2);
    expect(res.movimientos[0]?.monto.toFixed(2)).toBe("25000.50");
    expect(res.movimientos[1]?.monto.toFixed(2)).toBe("-1250.75");
  });

  it("lee XLSX real generado con exceljs y diferencia ocurrencias idénticas en la misma fecha", async () => {
    const fecha = new Date(Date.UTC(2026, 10, 25));
    const buffer = await generarXlsxBuffer([
      ["Interbank · Reporte de movimientos"],
      ["Fecha", "Descripción", "Nro operación", "Cargo", "Abono", "Moneda"],
      [fecha, "ITF", "", 0.05, null, "PEN"],
      [fecha, "ITF", "", 0.05, null, "PEN"],
      [fecha, "Abono cuota 14 Metrópoli", "OP-7712", null, 41800.0, "PEN"],
    ]);

    const primera = await leerExtractoInterbank({
      cuentaId: "cta-and-02",
      monedaCuenta: "PEN",
      nombreArchivo: "movimientos.xlsx",
      buffer,
    });
    const segunda = await leerExtractoInterbank({
      cuentaId: "cta-and-02",
      monedaCuenta: "PEN",
      nombreArchivo: "movimientos.xlsx",
      buffer,
    });

    expect(primera.formato).toBe("XLSX");
    expect(primera.totalFilasLeidas).toBe(3);
    expect(primera.movimientos[0]?.monto.toFixed(2)).toBe("-0.05");
    expect(primera.movimientos[1]?.monto.toFixed(2)).toBe("-0.05");
    expect(primera.movimientos[2]?.monto.toFixed(2)).toBe("41800.00");

    // Dos ITF legítimos idénticos el mismo día tienen claves distintas entre sí.
    expect(primera.movimientos[0]?.claveDeduplicacion).not.toBe(
      primera.movimientos[1]?.claveDeduplicacion,
    );
    // Volver a leer el mismo archivo genera exactamente las mismas claves (idempotencia).
    expect(primera.movimientos.map((m) => m.claveDeduplicacion)).toEqual(
      segunda.movimientos.map((m) => m.claveDeduplicacion),
    );
  });

  it("rechaza moneda distinta a la cuenta destino", async () => {
    const csv = ["Fecha,Descripción,Moneda,Monto", "28/11/2026,ABONO CLIENTE,USD,5000.00"].join(
      "\n",
    );

    await expect(
      leerExtractoInterbank({
        cuentaId: "cta-pen",
        monedaCuenta: "PEN",
        nombreArchivo: "extracto.csv",
        buffer: Buffer.from(csv, "utf8"),
      }),
    ).rejects.toMatchObject({ codigo: "FILAS_INVALIDAS" });
  });

  it("rechaza archivos .xls, .xlsx corrupto, tamaño mayor a 5 MB y cargo+abono simultáneos", async () => {
    await expect(
      leerExtractoInterbank({
        cuentaId: "cta-1",
        monedaCuenta: "PEN",
        nombreArchivo: "viejo.xls",
        buffer: Buffer.from("datos"),
      }),
    ).rejects.toBeInstanceOf(ErrorLectorExtracto);

    await expect(
      leerExtractoInterbank({
        cuentaId: "cta-1",
        monedaCuenta: "PEN",
        nombreArchivo: "falso.xlsx",
        buffer: Buffer.from("esto no es un zip"),
      }),
    ).rejects.toMatchObject({ codigo: "XLSX_INVALIDO" });

    await expect(
      leerExtractoInterbank({
        cuentaId: "cta-1",
        monedaCuenta: "PEN",
        nombreArchivo: "enorme.csv",
        buffer: Buffer.alloc(MAX_TAMANO_EXTRACTO_BYTES + 1, "a"),
      }),
    ).rejects.toMatchObject({ codigo: "ARCHIVO_DEMASIADO_GRANDE" });

    const csvSimultaneo = [
      "Fecha,Descripción,Cargo,Abono",
      "28/11/2026,MOV AMBIGUO,100.00,100.00",
    ].join("\n");
    await expect(
      leerExtractoInterbank({
        cuentaId: "cta-1",
        monedaCuenta: "PEN",
        nombreArchivo: "amb.csv",
        buffer: Buffer.from(csvSimultaneo, "utf8"),
      }),
    ).rejects.toMatchObject({ codigo: "FILAS_INVALIDAS" });
  });
});
