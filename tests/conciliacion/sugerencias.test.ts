import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { generarSugerenciasConciliacion } from "../../src/lib/conciliacion";

const dec = (v: string) => new Prisma.Decimal(v);
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("generarSugerenciasConciliacion", () => {
  it("propone GASTO_BANCARIO con confianza ALTA para ITF, comisión, mantenimiento y portes negativos", () => {
    const { sugerencias } = generarSugerenciasConciliacion({
      movimientos: [
        {
          id: "m1",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-25"),
          descripcion: "ITF",
          referenciaBanco: null,
          monto: dec("-2.40"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "m2",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-20"),
          descripcion: "Comisión mantenimiento de cuenta corriente",
          referenciaBanco: null,
          monto: dec("-45.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "m3",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-21"),
          descripcion: "DEVOLUCION COMISION",
          referenciaBanco: null,
          monto: dec("15.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
      ],
      aportes: [],
      solicitudes: [],
      abonos: [],
      cuotas: [],
    });

    expect(sugerencias.get("m1")).toMatchObject({
      tipo: "GASTO_BANCARIO",
      categoriaGasto: "ITF",
      confianza: "ALTA",
    });
    expect(sugerencias.get("m2")).toMatchObject({
      tipo: "GASTO_BANCARIO",
      categoriaGasto: "MANTENIMIENTO_CUENTA",
      confianza: "ALTA",
    });
    // Un ingreso positivo nunca debe sugerirse como gasto bancario.
    expect(sugerencias.get("m3")).toBeUndefined();
  });

  it("propone SOLICITUD_SUSCRIPCION, APORTE, ABONO y CUOTA_PROYECTO con niveles ALTA/MEDIA/BAJA y reporta diferencias de monto/moneda", () => {
    const { sugerencias, diferencias } = generarSugerenciasConciliacion({
      movimientos: [
        {
          id: "mov-sol-ok",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-28"),
          descripcion: "TRANSF INTERBANCARIA LB-AND-9988AA",
          referenciaBanco: "OP-1001",
          monto: dec("50000.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-sol-diff",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-28"),
          descripcion: "TRANSF LB-AND-DIFF01",
          referenciaBanco: null,
          monto: dec("49950.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-apo-med",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-24"),
          descripcion: "DEPOSITO EFECTIVO 8821",
          referenciaBanco: null,
          monto: dec("30000.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-apo-baja",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-10"),
          descripcion: "TRANSF BANCA MOVIL",
          referenciaBanco: null,
          monto: dec("18000.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-cuota",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-22"),
          descripcion: "ABONO METROPOLI SAC",
          referenciaBanco: "OP-418",
          monto: dec("41800.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-abono",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-27"),
          descripcion: "PAGO INTERES VALDIVIA",
          referenciaBanco: null,
          monto: dec("-3500.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-ya-conciliado",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-28"),
          descripcion: "TRANSF LB-AND-9988AA",
          referenciaBanco: null,
          monto: dec("50000.00"),
          moneda: "PEN",
          estadoConciliacion: "CONCILIADO",
        },
      ],
      solicitudes: [
        {
          id: "sol-1",
          fondoId: "f1",
          cuentaDestinoFondoId: "c1",
          moneda: "PEN",
          fecha: d("2026-11-27"),
          monto: dec("50000.00"),
          codigoReferenciaAporte: "LB-AND-9988AA",
          titularNombre: "Inversionista Demo Uno",
          documentoEnmascarado: "DNI ····1234",
        },
        {
          id: "sol-diff",
          fondoId: "f1",
          cuentaDestinoFondoId: "c1",
          moneda: "PEN",
          fecha: d("2026-11-27"),
          monto: dec("50000.00"),
          codigoReferenciaAporte: "LB-AND-DIFF01",
          titularNombre: "Inversionista Demo Dos",
          documentoEnmascarado: "DNI ····5678",
        },
      ],
      aportes: [
        {
          id: "apo-med",
          fondoId: "f1",
          moneda: "PEN",
          fecha: d("2026-11-21"),
          monto: dec("30000.00"),
          titularNombre: "Carlos Quispe",
          documentoEnmascarado: "DNI ····9012",
          suscripcionCodigoCorto: "SUS00912",
        },
        {
          id: "apo-baja",
          fondoId: "f1",
          moneda: "PEN",
          fecha: d("2026-11-22"),
          monto: dec("18000.00"),
          titularNombre: "Lucía Paredes",
          documentoEnmascarado: "DNI ····4455",
          suscripcionCodigoCorto: "SUS00455",
        },
      ],
      cuotas: [
        {
          id: "cuo-1",
          fondoId: "f1",
          moneda: "PEN",
          operacionNombre: "Mutuo M4",
          originadorRazonSocial: "Metrópoli SAC",
          originadorRuc: "20512345678",
          numeroCuota: 14,
          fechaVencimiento: d("2026-11-20"),
          montoEsperado: dec("41800.00"),
          referenciaPago: null,
          estado: "PENDIENTE",
        },
      ],
      abonos: [
        {
          id: "abn-1",
          fondoId: "f1",
          moneda: "PEN",
          fechaReferencia: d("2026-11-26"),
          monto: dec("3500.00"),
          tipo: "INTERES",
          estado: "PROGRAMADO",
          titularNombre: "Elena Valdivia",
          documentoEnmascarado: "DNI ····7788",
          suscripcionCodigoCorto: "SUS00788",
        },
      ],
    });

    expect(sugerencias.get("mov-sol-ok")).toMatchObject({
      tipo: "SOLICITUD_SUSCRIPCION",
      entidadId: "sol-1",
      confianza: "ALTA",
    });
    expect(sugerencias.get("mov-sol-diff")).toBeUndefined();
    expect(diferencias.get("mov-sol-diff")?.referencia).toBe("LB-AND-DIFF01");

    expect(sugerencias.get("mov-apo-med")).toMatchObject({
      tipo: "APORTE",
      entidadId: "apo-med",
      confianza: "MEDIA",
    });
    expect(sugerencias.get("mov-apo-baja")).toMatchObject({
      tipo: "APORTE",
      entidadId: "apo-baja",
      confianza: "BAJA",
    });
    expect(sugerencias.get("mov-cuota")).toMatchObject({
      tipo: "CUOTA_PROYECTO",
      entidadId: "cuo-1",
      confianza: "ALTA",
    });
    expect(sugerencias.get("mov-abono")).toMatchObject({
      tipo: "ABONO",
      entidadId: "abn-1",
      confianza: "ALTA",
    });
    expect(sugerencias.get("mov-ya-conciliado")).toBeUndefined();
  });

  it("aplica asignación 1 a 1 para no sugerir el mismo candidato a dos movimientos", () => {
    const { sugerencias } = generarSugerenciasConciliacion({
      movimientos: [
        {
          id: "mov-lejano",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-28"),
          descripcion: "TRANSFERENCIA A",
          referenciaBanco: null,
          monto: dec("20000.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
        {
          id: "mov-cercano",
          fondoId: "f1",
          cuentaId: "c1",
          fecha: d("2026-11-25"),
          descripcion: "TRANSFERENCIA B",
          referenciaBanco: null,
          monto: dec("20000.00"),
          moneda: "PEN",
          estadoConciliacion: "PENDIENTE",
        },
      ],
      aportes: [
        {
          id: "apo-unico",
          fondoId: "f1",
          moneda: "PEN",
          fecha: d("2026-11-25"),
          monto: dec("20000.00"),
          titularNombre: "Titular Único",
          documentoEnmascarado: "DNI ····0001",
          suscripcionCodigoCorto: "UNICO001",
        },
      ],
      solicitudes: [],
      abonos: [],
      cuotas: [],
    });

    expect(sugerencias.get("mov-cercano")?.entidadId).toBe("apo-unico");
    expect(sugerencias.get("mov-lejano")).toBeUndefined();
  });
});
