import { describe, expect, it } from "vitest";
import {
  calcularEstadoCorridaTrasPago,
  calcularRetencionIr,
  calcularTotalesCorrida,
  cumpleDobleControl,
  enmascararCuentaBancaria,
  ErrorAbonos,
  inferirTipoDocumento,
  parsearFechaUtc,
  validarConceptoCorrida,
  validarCuentaAbonoParticipe,
  validarMotivoManual,
  validarTasaRetencionIr,
} from "../../src/lib/abonos";

describe("cálculos de abonos y retención IR", () => {
  it("calcula retención IR 5% por defecto y neto exacto con Decimal", () => {
    const r = calcularRetencionIr({ rendimientoBruto: "4800.00", tasaRetencionIr: "5.00" });
    expect(r.rendimientoBruto.toFixed(2)).toBe("4800.00");
    expect(r.retencionIr.toFixed(2)).toBe("240.00");
    expect(r.netoAPagar.toFixed(2)).toBe("4560.00");
  });

  it("redondea half-up en centavos sin errores de punto flotante", () => {
    const r = calcularRetencionIr({ rendimientoBruto: "100.10", tasaRetencionIr: "5.00" });
    expect(r.retencionIr.toFixed(2)).toBe("5.01");
    expect(r.netoAPagar.toFixed(2)).toBe("95.09");
  });

  it("permite tasa IR configurable de 0 % o personalizada", () => {
    const rCero = calcularRetencionIr({ rendimientoBruto: "1500.00", tasaRetencionIr: "0" });
    expect(rCero.retencionIr.toFixed(2)).toBe("0.00");
    expect(rCero.netoAPagar.toFixed(2)).toBe("1500.00");

    const rQuince = calcularRetencionIr({ rendimientoBruto: "1000.00", tasaRetencionIr: "15.5" });
    expect(rQuince.retencionIr.toFixed(2)).toBe("155.00");
    expect(rQuince.netoAPagar.toFixed(2)).toBe("845.00");
  });

  it("suma totales separando archivo bancario y pago manual y rechaza monedas mixtas", () => {
    const totales = calcularTotalesCorrida("PEN", [
      {
        moneda: "PEN",
        rendimientoBruto: "1000.00",
        retencionIr: "50.00",
        netoAPagar: "950.00",
        estado: "PENDIENTE",
      },
      {
        moneda: "PEN",
        rendimientoBruto: "2000.00",
        retencionIr: "100.00",
        netoAPagar: "1900.00",
        estado: "MANUAL",
      },
    ]);

    expect(totales.totalBruto.toFixed(2)).toBe("3000.00");
    expect(totales.totalRetencionIr.toFixed(2)).toBe("150.00");
    expect(totales.totalNeto.toFixed(2)).toBe("2850.00");
    expect(totales.cantidadBanco).toBe(1);
    expect(totales.cantidadManuales).toBe(1);
    expect(totales.totalNetoBanco.toFixed(2)).toBe("950.00");
    expect(totales.totalNetoManual.toFixed(2)).toBe("1900.00");

    expect(() =>
      calcularTotalesCorrida("PEN", [
        {
          moneda: "USD",
          rendimientoBruto: "100.00",
          retencionIr: "5.00",
          netoAPagar: "95.00",
          estado: "PENDIENTE",
        },
      ]),
    ).toThrowError(ErrorAbonos);
  });

  it("enmascara cuentas bancarias dejando solo los últimos 4 dígitos", () => {
    expect(enmascararCuentaBancaria("BCP", "193-00112233-0-44")).toBe("BCP ···3044");
    expect(enmascararCuentaBancaria("Interbank", "00389800000000000932")).toBe("Interbank ···0932");
    expect(enmascararCuentaBancaria("BBVA", "")).toBeNull();
  });

  it("infiere tipo de documento a partir de referencia enmascarada", () => {
    expect(inferirTipoDocumento("DNI ····4821")).toBe("DNI");
    expect(inferirTipoDocumento("RUC 20······142")).toBe("RUC");
    expect(inferirTipoDocumento("CE ····1234")).toBe("OTRO");
  });

  it("evalúa doble control y transición de estado agregado de corrida", () => {
    expect(cumpleDobleControl("user-a", "user-b")).toBe(true);
    expect(cumpleDobleControl("user-a", "user-a")).toBe(false);
    expect(cumpleDobleControl("", "user-b")).toBe(false);

    expect(calcularEstadoCorridaTrasPago(["ENVIADO_BANCO", "MANUAL"])).toBe("ENVIADO_BANCO");
    expect(calcularEstadoCorridaTrasPago(["PAGADO", "ENVIADO_BANCO"])).toBe("PAGADA_PARCIAL");
    expect(calcularEstadoCorridaTrasPago(["PAGADO", "PAGADO"])).toBe("PAGADA");
  });
});

describe("validaciones de abonos", () => {
  it("valida tasa de retención IR, fecha UTC, concepto y motivo manual", () => {
    expect(validarTasaRetencionIr("").toFixed(2)).toBe("5.00");
    expect(validarTasaRetencionIr("7.5").toFixed(2)).toBe("7.50");
    expect(() => validarTasaRetencionIr("-1")).toThrowError(ErrorAbonos);
    expect(() => validarTasaRetencionIr("45")).toThrowError(ErrorAbonos);

    expect(parsearFechaUtc("2026-12-31").toISOString()).toBe("2026-12-31T00:00:00.000Z");
    expect(() => parsearFechaUtc("2026-02-31")).toThrowError(ErrorAbonos);

    expect(validarConceptoCorrida("  Rendimiento   dic 2026 ")).toBe("Rendimiento dic 2026");
    expect(() => validarConceptoCorrida("a")).toThrowError(ErrorAbonos);

    expect(validarMotivoManual("Cuenta en revisión")).toBe("Cuenta en revisión");
    expect(() => validarMotivoManual("no")).toThrowError(ErrorAbonos);
  });

  it("valida cuenta bancaria de abono y longitud estricta para CCI", () => {
    const ok = validarCuentaAbonoParticipe({
      bancoAbono: "Interbank",
      tipoCuentaAbono: "CCI",
      monedaCuentaAbono: "PEN",
      numeroCuentaAbono: "00389800000000000001",
    });
    expect(ok.numeroCuentaAbono).toBe("00389800000000000001");

    expect(() =>
      validarCuentaAbonoParticipe({
        bancoAbono: "Interbank",
        tipoCuentaAbono: "CCI",
        monedaCuentaAbono: "PEN",
        numeroCuentaAbono: "12345678",
      }),
    ).toThrowError(ErrorAbonos);
  });
});
