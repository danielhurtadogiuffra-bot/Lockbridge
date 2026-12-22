import { describe, expect, it } from "vitest";
import {
  construirBorradorMemoriaAnual,
  construirFilasParticipes,
  enmascararCuenta,
  enmascararDocumento,
  FORMATOS_SMV_PENDIENTES,
  SECCIONES_MEMORIA_CATALOGO,
} from "../../src/lib/reportes";
import { crearDatosBasePrueba } from "./fixtures";

const FRASES_PROHIBIDAS = [
  /fondos?\s+privados?/i,
  /no\s+supervisado/i,
  /oferta\s+privada/i,
  /rentabilidad\s+garantizada/i,
  /sin\s+riesgo/i,
  /inversi[oó]n\s+segura/i,
  /capital\s+protegido/i,
  /asambleas?/i,
  /factoring/i,
  /!/,
];

describe("borrador de memoria anual", () => {
  it("genera exactamente las 8 secciones y fuentes del mockup Backoffice.dc.html", () => {
    const datos = crearDatosBasePrueba();
    const borrador = construirBorradorMemoriaAnual(datos);

    expect(borrador.secciones).toHaveLength(8);
    expect(borrador.secciones.map((s) => [s.titulo, s.fuente])).toEqual(
      SECCIONES_MEMORIA_CATALOGO.map((s) => [s.titulo, s.fuente]),
    );
    expect(borrador.secciones[0]?.titulo).toBe("Datos generales y política de inversiones");
    expect(borrador.secciones[0]?.fuente).toBe("Reglamento vigente");
    expect(borrador.secciones[4]?.titulo).toBe(
      "Cartera por proyecto: originador, saldo, vencimiento, valor y LTV",
    );
    expect(borrador.secciones[4]?.fuente).toBe("Supervisión");
    expect(borrador.secciones[7]?.titulo).toBe("Estados financieros auditados");
    expect(borrador.secciones[7]?.fuente).toBe("Se adjunta al recibirlos del auditor");
    expect(borrador.secciones[7]?.estado).toBe("PENDIENTE");
    expect(borrador.seccionesCompletas).toBe(7);
    expect(borrador.seccionesTotal).toBe(8);
  });

  it("marca la sección 8 como COMPLETO cuando existe el documento de estados auditados", () => {
    const datos = crearDatosBasePrueba({
      estadosAuditadosDoc: {
        id: "doc-aud-1",
        codigoDocumento: "eeff-auditados-2026",
        tipo: "REPORTE",
        nombre: "Estados financieros auditados 2026",
        nombreArchivo: "eeff-auditados-2026.pdf",
        version: 1,
        esActual: true,
        visibleParaInversionistas: true,
        createdAt: new Date("2027-03-10T00:00:00.000Z"),
      },
    });
    const borrador = construirBorradorMemoriaAnual(datos);
    expect(borrador.secciones[7]?.estado).toBe("COMPLETO");
    expect(borrador.seccionesCompletas).toBe(8);
  });

  it("calcula saldo de capital y LTV con Decimal en cartera de proyectos", () => {
    const borrador = construirBorradorMemoriaAnual(crearDatosBasePrueba());
    const proyecto = borrador.carteraProyectos[0];
    expect(proyecto?.saldoCapital).toBe("1000000.00");
    expect(proyecto?.valorGarantia).toBe("2000000.00");
    expect(proyecto?.ltvPct).toBe("50.00");
    expect(borrador.totalPagosPagadosAnio).toBe("35000.10");
    expect(borrador.totalPagosProgramadosAnio).toBe("35000.20");
    expect(borrador.totalFlujoRealAnio).toBe("255000.40");
    expect(borrador.totalFlujoProyectadoAnio).toBe("250000.00");
  });

  it("mantiene el stub de formatos SMV pendientes de opinión legal", () => {
    expect(FORMATOS_SMV_PENDIENTES.length).toBeGreaterThanOrEqual(1);
    for (const formato of FORMATOS_SMV_PENDIENTES) {
      expect(formato.estado).toBe("PENDIENTE_OPINION_LEGAL");
    }
  });

  it("enmascara documentos y cuentas bancarias sin exponer dígitos completos", () => {
    expect(enmascararDocumento("41234567")).toBe("****4567");
    expect(enmascararDocumento("****8899")).toBe("****8899");
    expect(enmascararCuenta("200-3004005006")).toBe("****5006");

    const filas = construirFilasParticipes(crearDatosBasePrueba(), "1.10200000");
    expect(filas[0]?.documentoEnmascarado).toBe("****4567");
    expect(filas[0]?.cuentaAbonoEnmascarada).toBe("****5006");
    expect(JSON.stringify(filas)).not.toContain("41234567");
    expect(JSON.stringify(filas)).not.toContain("200-3004005006");
  });

  it("respeta las reglas de voz y arquetipo sin expresiones prohibidas", () => {
    const borrador = construirBorradorMemoriaAnual(crearDatosBasePrueba());
    const todoElTexto = [
      borrador.notaRentabilidad,
      borrador.notaSmv,
      ...borrador.secciones.flatMap((s) => [s.titulo, s.fuente, s.resumen, ...s.parrafos]),
    ].join("\n");

    for (const patron of FRASES_PROHIBIDAS) {
      expect(todoElTexto).not.toMatch(patron);
    }
    expect(borrador.notaRentabilidad).toBe(
      "Las rentabilidades pasadas no garantizan resultados futuros.",
    );
  });
});
