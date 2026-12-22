import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { generarXlsxReporte, neutralizarCeldaFormula } from "../../src/lib/reportes";
import { crearDatosBasePrueba } from "./fixtures";

async function cargarWorkbook(bytes: Buffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  await wb.xlsx.load(ab);
  return wb;
}

describe("generador XLSX de reportes", () => {
  it("neutraliza payloads de inyección de fórmulas (= + - @ \\t \\r)", () => {
    expect(neutralizarCeldaFormula("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(neutralizarCeldaFormula("+1")).toBe("'+1");
    expect(neutralizarCeldaFormula("-1")).toBe("'-1");
    expect(neutralizarCeldaFormula("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(neutralizarCeldaFormula("\t=1+1")).toBe("'\t=1+1");
    expect(neutralizarCeldaFormula("\r=1+1")).toBe("'\r=1+1");
    expect(neutralizarCeldaFormula("Texto normal")).toBe("Texto normal");
  });

  it("exporta registro de partícipes con documentos y cuentas enmascarados y fórmulas neutralizadas", async () => {
    const base = crearDatosBasePrueba();
    base.suscripciones[0]!.participeNombre = "=CMD|' /C calc'!A0";
    base.suscripciones[0]!.participeBancoAbono = "@SUM(A1:A2)";
    base.suscripciones[1]!.participeNombre = "+1";
    base.suscripciones[1]!.participeBancoAbono = "-1";

    const { bytes, nombreArchivo } = await generarXlsxReporte("participes", base);
    expect(nombreArchivo).toBe("fnd-pru-01-registro-participes-2026.xlsx");

    const wb = await cargarWorkbook(bytes);
    const sheet = wb.getWorksheet("Registro de partícipes");
    expect(sheet).toBeDefined();

    const valoresTexto: string[] = [];
    sheet!.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === "string") {
          valoresTexto.push(cell.value);
        }
      });
    });

    expect(valoresTexto).toContain("'=CMD|' /C calc'!A0");
    expect(valoresTexto).toContain("'@SUM(A1:A2)");
    expect(valoresTexto).toContain("'+1");
    expect(valoresTexto).toContain("'-1");
    expect(valoresTexto).toContain("****4567");
    expect(valoresTexto).toContain("****5006");
    expect(valoresTexto.join(" ")).not.toContain("41234567");
    expect(valoresTexto.join(" ")).not.toContain("200-3004005006");
  });

  it("exporta valor cuota y cuotas con variación mensual", async () => {
    const { bytes, nombreArchivo } = await generarXlsxReporte(
      "valor_cuota",
      crearDatosBasePrueba(),
    );
    expect(nombreArchivo).toBe("fnd-pru-01-valor-cuota-2026.xlsx");

    const wb = await cargarWorkbook(bytes);
    const sheet = wb.getWorksheet("Valor cuota y cuotas");
    expect(sheet).toBeDefined();
    expect(sheet!.getCell(5, 4).value).toBe("2026-01-31");
    expect(sheet!.getCell(5, 6).value).toBe(1.0605);
    expect(sheet!.getCell(5, 7).value).toBe(1); // +1.00 % respecto a dic 2025 (1.05 -> 1.0605)
  });

  it("exporta pagos del año con totales exactos en Decimal excluyendo anulados", async () => {
    const { bytes, nombreArchivo } = await generarXlsxReporte("pagos", crearDatosBasePrueba());
    expect(nombreArchivo).toBe("fnd-pru-01-pagos-2026.xlsx");

    const wb = await cargarWorkbook(bytes);
    const sheet = wb.getWorksheet("Pagos del año");
    expect(sheet).toBeDefined();
    // 3 filas de datos (rows 5, 6, 7) + total en row 8
    expect(sheet!.getCell(8, 1).value).toBe("Total (sin anulados)");
    expect(sheet!.getCell(8, 10).value).toBe(70000.3); // 35000.10 + 35000.20 (Decimal exacto)
  });

  it("exporta resultado operativo con dos hojas y neutralización de comentarios", async () => {
    const base = crearDatosBasePrueba();
    base.flujosMensuales[0]!.comentario = '=HYPERLINK("https://ejemplo.pe")';

    const { bytes, nombreArchivo } = await generarXlsxReporte("resultado_operativo", base);
    expect(nombreArchivo).toBe("fnd-pru-01-resultado-operativo-2026.xlsx");

    const wb = await cargarWorkbook(bytes);
    const sCierres = wb.getWorksheet("Cierres mensuales");
    const sFlujos = wb.getWorksheet("Flujo real vs proyectado");
    expect(sCierres).toBeDefined();
    expect(sFlujos).toBeDefined();
    expect(sFlujos!.getCell(5, 7).value).toBe('\'=HYPERLINK("https://ejemplo.pe")');
    // Total acumulado row 7: proy 250000.00, real 255000.40, desv 5000.40
    expect(sFlujos!.getCell(7, 3).value).toBe(250000);
    expect(sFlujos!.getCell(7, 4).value).toBe(255000.4);
    expect(sFlujos!.getCell(7, 5).value).toBe(5000.4);
  });
});
