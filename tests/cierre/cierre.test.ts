import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorCierre,
  calcularResumenFlujoMensual,
  calcularValorCuota,
  calcularVariacionPorcentual,
  construirHistorialCierres,
  construirPayloadOneSheetDesdeCierre,
  construirSerieCierresVigentes,
  enriquecerFlujosMensuales,
  validarMesCierre,
  validarMonedaFondo,
  validarMontoFlujo,
  validarMotivoAjuste,
  validarNumeroCuotas,
  validarPatrimonioNeto,
  type CierreMensualRegistro,
  type FlujoMensualRegistro,
  type FondoResumenCierre,
} from "../../src/lib/cierre";
import { validarIndicadoresOneSheet, validarResumenEjecutivo } from "../../src/lib/onesheet";
import { crearServicioCierre, type RepositorioCierre } from "../../src/server/cierre";

const D = (v: string | number) => new Prisma.Decimal(v);

const FONDO_ANDINO: FondoResumenCierre = {
  id: "fnd-and-01",
  codigo: "FND-AND-01",
  nombre: "Fondo Andino Renta Fija I",
  moneda: "PEN",
  tipoRenta: "FIJA",
  estado: "ACTIVO",
};

const FONDO_PACIFICO: FondoResumenCierre = {
  id: "fnd-pac-02",
  codigo: "FND-PAC-02",
  nombre: "Fondo Pacífico Inmobiliario II",
  moneda: "USD",
  tipoRenta: "VARIABLE",
  estado: "ACTIVO",
};

const ADMIN: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  nombre: "Lucía Mendoza",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const BACKOFFICE_ANDINO: UsuarioAcceso = {
  id: "u-bo",
  email: "backoffice@ejemplo.pe",
  nombre: "Carlos Paredes",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-and-01", rol: "BACKOFFICE" }],
};

const INVERSIONES: UsuarioAcceso = {
  id: "u-inv",
  email: "inversiones@ejemplo.pe",
  nombre: "Valeria Quispe",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-and-01", rol: "INVERSIONES" }],
};

const INVERSIONISTA: UsuarioAcceso = {
  id: "u-prt",
  email: "inversionista@ejemplo.pe",
  nombre: "Diego Morales",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fnd-and-01", rol: "INVERSIONISTA" }],
};

interface AuditEvento {
  action: string;
  entityType: string;
  entityId: string | null;
  actorId: string | null;
  metadata: Record<string, unknown>;
}

function crearRepositorioEnMemoria(
  fondosIniciales: FondoResumenCierre[] = [FONDO_ANDINO, FONDO_PACIFICO],
) {
  const fondos = new Map<string, FondoResumenCierre>(fondosIniciales.map((f) => [f.id, f]));
  const cierres: CierreMensualRegistro[] = [];
  const flujos: FlujoMensualRegistro[] = [];
  const auditoria: AuditEvento[] = [];
  let seq = 1;
  const ahoraFijo = new Date("2026-12-01T15:00:00.000Z");

  const repo: RepositorioCierre = {
    ahora: () => ahoraFijo,

    async buscarFondoPorId(fondoId) {
      return fondos.get(fondoId) ?? null;
    },

    async listarFondos(filtroIds) {
      const todos = Array.from(fondos.values());
      if (!filtroIds) return todos;
      return todos.filter((f) => filtroIds.includes(f.id));
    },

    async obtenerDatosFondoCierre(fondoId) {
      const fondo = fondos.get(fondoId);
      if (!fondo) return null;
      return {
        fondo,
        cuotasSuscritasActuales: D("1480000.00000000"),
        valoresCuota: [
          {
            fecha: new Date("2026-10-31T00:00:00.000Z"),
            moneda: fondo.moneda,
            valor: D("1.09140000"),
          },
          {
            fecha: new Date("2026-11-30T00:00:00.000Z"),
            moneda: fondo.moneda,
            valor: D("1.10200000"),
          },
        ],
        cierres: cierres.filter((c) => c.fondoId === fondoId).map((c) => ({ ...c })),
        flujos: flujos.filter((f) => f.fondoId === fondoId).map((f) => ({ ...f })),
      };
    },

    async buscarCierrePorId(cierreId) {
      const encontrado = cierres.find((c) => c.id === cierreId);
      return encontrado ? { ...encontrado } : null;
    },

    async guardarBorradorConAuditoria(input) {
      const delMes = cierres
        .filter((c) => c.fondoId === input.fondoId && c.mes === input.mes)
        .sort((a, b) => b.version - a.version);

      if (delMes.some((c) => c.estado === "APROBADO" || c.estado === "AJUSTE")) {
        throw new ErrorCierre(
          "CONFLICTO",
          "Este mes ya tiene un cierre aprobado y no se puede editar. Registra un ajuste auditado con el motivo de la corrección.",
        );
      }

      const borrador = delMes.find((c) => c.estado === "BORRADOR");
      let registro: CierreMensualRegistro;
      let operacion: "crear" | "actualizar";

      if (borrador) {
        operacion = "actualizar";
        borrador.moneda = input.moneda;
        borrador.patrimonioNeto = input.patrimonioNeto;
        borrador.numeroCuotas = input.numeroCuotas;
        borrador.valorCuota = input.valorCuota;
        borrador.observaciones = input.observaciones;
        borrador.updatedAt = ahoraFijo;
        registro = { ...borrador };
      } else {
        operacion = "crear";
        registro = {
          id: `cie-${seq++}`,
          fondoId: input.fondoId,
          mes: input.mes,
          moneda: input.moneda,
          patrimonioNeto: input.patrimonioNeto,
          numeroCuotas: input.numeroCuotas,
          valorCuota: input.valorCuota,
          estado: "BORRADOR",
          version: 1,
          cierreOrigenId: null,
          motivoAjuste: null,
          observaciones: input.observaciones,
          creadoPorId: input.actorId,
          creadoPorCorreo: input.actorEmail,
          aprobadoPorId: null,
          aprobadoPorCorreo: null,
          aprobadoEn: null,
          oneSheetReporteId: null,
          oneSheetGeneradoEn: null,
          createdAt: ahoraFijo,
          updatedAt: ahoraFijo,
        };
        cierres.push(registro);
      }

      auditoria.push({
        action: "CIERRE_BORRADOR_GUARDADO",
        entityType: "CierreMensual",
        entityId: registro.id,
        actorId: input.actorId,
        metadata: {
          fondoId: registro.fondoId,
          mes: registro.mes,
          moneda: registro.moneda,
          valorCuota: registro.valorCuota.toFixed(8),
          operacion,
        },
      });

      return { ...registro };
    },

    async aprobarCierreConAuditoria(input) {
      const target = cierres.find((c) => c.id === input.cierreId);
      if (!target) throw new ErrorCierre("NO_ENCONTRADO", "No encontrado");
      if (target.estado !== "BORRADOR") {
        throw new ErrorCierre("CONFLICTO", "Solo borrador se aprueba");
      }
      target.estado = "APROBADO";
      target.aprobadoPorId = input.actorId;
      target.aprobadoPorCorreo = input.actorEmail;
      target.aprobadoEn = input.aprobadoEn;
      target.updatedAt = input.aprobadoEn;

      auditoria.push({
        action: "CIERRE_APROBADO",
        entityType: "CierreMensual",
        entityId: target.id,
        actorId: input.actorId,
        metadata: {
          fondoId: target.fondoId,
          mes: target.mes,
          version: target.version,
          valorCuota: target.valorCuota.toFixed(8),
        },
      });

      return { ...target };
    },

    async crearAjusteConAuditoria(input) {
      const origen = cierres.find((c) => c.id === input.cierreOrigenId);
      if (!origen) throw new ErrorCierre("NO_ENCONTRADO", "No encontrado");
      if (origen.estado === "BORRADOR") {
        throw new ErrorCierre("CONFLICTO", "No se ajusta un borrador");
      }

      const maxVersion = Math.max(
        ...cierres
          .filter((c) => c.fondoId === origen.fondoId && c.mes === origen.mes)
          .map((c) => c.version),
      );

      const ajuste: CierreMensualRegistro = {
        id: `cie-${seq++}`,
        fondoId: origen.fondoId,
        mes: origen.mes,
        moneda: input.moneda,
        patrimonioNeto: input.patrimonioNeto,
        numeroCuotas: input.numeroCuotas,
        valorCuota: input.valorCuota,
        estado: "AJUSTE",
        version: maxVersion + 1,
        cierreOrigenId: origen.id,
        motivoAjuste: input.motivoAjuste,
        observaciones: input.observaciones,
        creadoPorId: input.actorId,
        creadoPorCorreo: input.actorEmail,
        aprobadoPorId: input.actorId,
        aprobadoPorCorreo: input.actorEmail,
        aprobadoEn: input.aprobadoEn,
        oneSheetReporteId: null,
        oneSheetGeneradoEn: null,
        createdAt: input.aprobadoEn,
        updatedAt: input.aprobadoEn,
      };
      cierres.push(ajuste);

      auditoria.push({
        action: "CIERRE_AJUSTE_CREADO",
        entityType: "CierreMensual",
        entityId: ajuste.id,
        actorId: input.actorId,
        metadata: {
          fondoId: ajuste.fondoId,
          mes: ajuste.mes,
          cierreOrigenId: origen.id,
          versionAnterior: origen.version,
          version: ajuste.version,
          valorCuotaAnterior: origen.valorCuota.toFixed(8),
          valorCuota: ajuste.valorCuota.toFixed(8),
          motivoAjuste: input.motivoAjuste,
        },
      });

      return { ...ajuste };
    },

    async guardarFlujoConAuditoria(input) {
      const idx = flujos.findIndex((f) => f.fondoId === input.fondoId && f.mes === input.mes);
      const operacion = idx >= 0 ? "actualizar" : "crear";
      let registro: FlujoMensualRegistro;

      if (idx >= 0) {
        const previo = flujos[idx]!;
        registro = {
          ...previo,
          moneda: input.moneda,
          flujoProyectado: input.flujoProyectado,
          flujoReal: input.flujoReal,
          comentario: input.comentario,
          actualizadoPorId: input.actorId,
          actualizadoPorCorreo: input.actorEmail,
          updatedAt: ahoraFijo,
        };
        flujos[idx] = registro;
      } else {
        registro = {
          id: `flj-${seq++}`,
          fondoId: input.fondoId,
          mes: input.mes,
          moneda: input.moneda,
          flujoProyectado: input.flujoProyectado,
          flujoReal: input.flujoReal,
          comentario: input.comentario,
          actualizadoPorId: input.actorId,
          actualizadoPorCorreo: input.actorEmail,
          createdAt: ahoraFijo,
          updatedAt: ahoraFijo,
        };
        flujos.push(registro);
      }

      auditoria.push({
        action: "FLUJO_MENSUAL_GUARDADO",
        entityType: "FlujoMensual",
        entityId: registro.id,
        actorId: input.actorId,
        metadata: {
          fondoId: registro.fondoId,
          mes: registro.mes,
          moneda: registro.moneda,
          flujoProyectado: registro.flujoProyectado.toFixed(2),
          flujoReal: registro.flujoReal.toFixed(2),
          desviacionPorcentaje: input.desviacionPorcentaje
            ? input.desviacionPorcentaje.toFixed(2)
            : null,
          operacion,
        },
      });

      return { ...registro };
    },

    async registrarOneSheetEnCierreConAuditoria(input) {
      const target = cierres.find((c) => c.id === input.cierreId);
      if (!target) throw new ErrorCierre("NO_ENCONTRADO", "No encontrado");
      target.oneSheetReporteId = input.reporteId;
      target.oneSheetGeneradoEn = input.generadoEn;

      auditoria.push({
        action: "CIERRE_ONESHEET_GENERADO",
        entityType: "CierreMensual",
        entityId: target.id,
        actorId: input.actorId,
        metadata: {
          fondoId: input.fondoId,
          mes: input.mes,
          reporteId: input.reporteId,
          version: input.version,
          estado: input.estado,
        },
      });

      return { ...target };
    },
  };

  return { repo, cierres, flujos, auditoria };
}

describe("dominio cierre mensual (Decimal puro)", () => {
  it("calcula valor cuota exacto a 8 decimales y rechaza cuotas <= 0", () => {
    const vc = calcularValorCuota(D("1630960.00"), D("1480000.00000000"));
    expect(vc.toFixed(8)).toBe("1.10200000");

    const vcFraccion = calcularValorCuota(D("1000000.00"), D("300000.00000000"));
    expect(vcFraccion.toFixed(8)).toBe("3.33333333");

    expect(() => calcularValorCuota(D("1000.00"), D("0"))).toThrow(ErrorCierre);
    expect(() => calcularValorCuota(D("1000.00"), D("-5"))).toThrow(ErrorCierre);
    expect(() => calcularValorCuota(D("-1.00"), D("10"))).toThrow(ErrorCierre);
  });

  it("calcula variación porcentual mensual y maneja ausencia de cierre previo", () => {
    expect(calcularVariacionPorcentual(D("1.10200000"), null)).toBeNull();
    expect(calcularVariacionPorcentual(D("1.10200000"), D("0"))).toBeNull();
    expect(calcularVariacionPorcentual(D("1.10200000"), D("1.09140000"))?.toFixed(2)).toBe("0.97");
    expect(calcularVariacionPorcentual(D("1.05000000"), D("1.10000000"))?.toFixed(2)).toBe("-4.55");
  });

  it("valida mes, moneda, montos decimales y motivo obligatorio de ajuste", () => {
    expect(validarMesCierre("2026-11")).toBe("2026-11");
    expect(() => validarMesCierre("2026-13")).toThrow(ErrorCierre);
    expect(() => validarMesCierre("nov-2026")).toThrow(ErrorCierre);

    expect(validarMonedaFondo("PEN", "PEN")).toBe("PEN");
    expect(validarMonedaFondo(undefined, "USD")).toBe("USD");
    expect(() => validarMonedaFondo("USD", "PEN")).toThrow(ErrorCierre);

    expect(validarPatrimonioNeto("1,630,960.00").toFixed(2)).toBe("1630960.00");
    expect(() => validarPatrimonioNeto("-10.00")).toThrow(ErrorCierre);
    expect(() => validarPatrimonioNeto("10.123")).toThrow(ErrorCierre);

    expect(validarNumeroCuotas("1480000.12345678").toFixed(8)).toBe("1480000.12345678");
    expect(() => validarNumeroCuotas("0")).toThrow(ErrorCierre);
    expect(() => validarNumeroCuotas("10.123456789")).toThrow(ErrorCierre);

    expect(validarMontoFlujo("-25000.50", "el flujo real").toFixed(2)).toBe("-25000.50");
    expect(() => validarMotivoAjuste("corto")).toThrow(ErrorCierre);
    expect(validarMotivoAjuste("Rectificación por tasación actualizada de garantía")).toBe(
      "Rectificación por tasación actualizada de garantía",
    );
  });

  it("calcula desviación de flujo real contra proyectado incluyendo negativos y cero", () => {
    const bajo = calcularResumenFlujoMensual("2026-11", "USD", D("150000.00"), D("117000.00"));
    expect(bajo.desviacionMonto.toFixed(2)).toBe("-33000.00");
    expect(bajo.desviacionPorcentaje?.toFixed(2)).toBe("-22.00");
    expect(bajo.comparativa).toBe("bajo");
    expect(bajo.fraseResumen).toContain("22.00 % bajo lo proyectado");

    const sobre = calcularResumenFlujoMensual("2026-10", "PEN", D("100000.00"), D("115000.00"));
    expect(sobre.comparativa).toBe("sobre");
    expect(sobre.desviacionPorcentaje?.toFixed(2)).toBe("15.00");

    const enLinea = calcularResumenFlujoMensual("2026-09", "PEN", D("150000.00"), D("150000.00"));
    expect(enLinea.comparativa).toBe("en_linea");

    const baseCero = calcularResumenFlujoMensual("2026-08", "USD", D("0.00"), D("-12000.00"));
    expect(baseCero.desviacionPorcentaje).toBeNull();
    expect(baseCero.comparativa).toBe("bajo");
  });

  it("construye serie vigente usando el último ajuste sin perder el registro aprobado original", () => {
    const base: CierreMensualRegistro[] = [
      {
        id: "c-oct",
        fondoId: "fnd-and-01",
        mes: "2026-10",
        moneda: "PEN",
        patrimonioNeto: D("1091400.00"),
        numeroCuotas: D("1000000"),
        valorCuota: D("1.09140000"),
        estado: "APROBADO",
        version: 1,
        cierreOrigenId: null,
        motivoAjuste: null,
        observaciones: null,
        creadoPorId: "u-admin",
        creadoPorCorreo: "admin@ejemplo.pe",
        aprobadoPorId: "u-admin",
        aprobadoPorCorreo: "admin@ejemplo.pe",
        aprobadoEn: new Date("2026-11-01T10:00:00.000Z"),
        oneSheetReporteId: null,
        oneSheetGeneradoEn: null,
        createdAt: new Date("2026-11-01T09:00:00.000Z"),
        updatedAt: new Date("2026-11-01T10:00:00.000Z"),
      },
      {
        id: "c-nov-v1",
        fondoId: "fnd-and-01",
        mes: "2026-11",
        moneda: "PEN",
        patrimonioNeto: D("1100000.00"),
        numeroCuotas: D("1000000"),
        valorCuota: D("1.10000000"),
        estado: "APROBADO",
        version: 1,
        cierreOrigenId: null,
        motivoAjuste: null,
        observaciones: null,
        creadoPorId: "u-admin",
        creadoPorCorreo: "admin@ejemplo.pe",
        aprobadoPorId: "u-admin",
        aprobadoPorCorreo: "admin@ejemplo.pe",
        aprobadoEn: new Date("2026-12-01T10:00:00.000Z"),
        oneSheetReporteId: null,
        oneSheetGeneradoEn: null,
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      {
        id: "c-nov-v2",
        fondoId: "fnd-and-01",
        mes: "2026-11",
        moneda: "PEN",
        patrimonioNeto: D("1102000.00"),
        numeroCuotas: D("1000000"),
        valorCuota: D("1.10200000"),
        estado: "AJUSTE",
        version: 2,
        cierreOrigenId: "c-nov-v1",
        motivoAjuste: "Ajuste por provisión de gasto fiduciario",
        observaciones: null,
        creadoPorId: "u-admin",
        creadoPorCorreo: "admin@ejemplo.pe",
        aprobadoPorId: "u-admin",
        aprobadoPorCorreo: "admin@ejemplo.pe",
        aprobadoEn: new Date("2026-12-02T10:00:00.000Z"),
        oneSheetReporteId: null,
        oneSheetGeneradoEn: null,
        createdAt: new Date("2026-12-02T10:00:00.000Z"),
        updatedAt: new Date("2026-12-02T10:00:00.000Z"),
      },
    ];

    const vigentes = construirSerieCierresVigentes(base);
    expect(vigentes).toHaveLength(2);
    expect(vigentes[0]?.id).toBe("c-nov-v2");
    expect(vigentes[0]?.variacionMensualPorcentaje?.toFixed(2)).toBe("0.97");
    expect(vigentes[0]?.cantidadAjustes).toBe(1);
    expect(vigentes[1]?.id).toBe("c-oct");
    expect(vigentes[1]?.variacionMensualPorcentaje).toBeNull();

    const historial = construirHistorialCierres(base);
    expect(historial).toHaveLength(3);
    const original = historial.find((h) => h.id === "c-nov-v1");
    expect(original?.estado).toBe("APROBADO");
    expect(original?.tieneVersionesPosteriores).toBe(true);
    expect(original?.valorCuota.toFixed(8)).toBe("1.10000000");
  });

  it("arma payload válido para guardarBorradorOneSheet incluyendo flujo negativo y textos largos", () => {
    const [cierre] = construirSerieCierresVigentes([
      {
        id: "c-1",
        fondoId: "fnd-and-01",
        mes: "2026-11",
        moneda: "PEN",
        patrimonioNeto: D("1630960.00"),
        numeroCuotas: D("1480000"),
        valorCuota: D("1.10200000"),
        estado: "AJUSTE",
        version: 2,
        cierreOrigenId: "c-0",
        motivoAjuste: "M".repeat(950),
        observaciones: null,
        creadoPorId: "u-admin",
        creadoPorCorreo: "admin@ejemplo.pe",
        aprobadoPorId: "u-admin",
        aprobadoPorCorreo: "admin@ejemplo.pe",
        aprobadoEn: new Date("2026-12-01T10:00:00.000Z"),
        oneSheetReporteId: null,
        oneSheetGeneradoEn: null,
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    ]);

    const flujos = enriquecerFlujosMensuales([
      {
        id: "f-1",
        fondoId: "fnd-and-01",
        mes: "2026-11",
        moneda: "PEN",
        flujoProyectado: D("150000.00"),
        flujoReal: D("-20000.00"),
        comentario: "C".repeat(950),
        actualizadoPorId: "u-admin",
        actualizadoPorCorreo: "admin@ejemplo.pe",
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        updatedAt: new Date("2026-12-01T09:00:00.000Z"),
      },
    ]);

    const payload = construirPayloadOneSheetDesdeCierre({
      fondo: FONDO_ANDINO,
      cierre: cierre!,
      flujos,
    });

    expect(() => validarResumenEjecutivo(payload.resumenEjecutivo)).not.toThrow();
    expect(() => validarIndicadoresOneSheet(payload.indicadoresJson)).not.toThrow();
    expect(payload.resumenEjecutivo.length).toBeLessThanOrEqual(2000);
    expect(payload.indicadoresJson.barras[0]?.mensual).toBe(0);
    expect(payload.indicadoresJson.filasEjecucion.some((f) => f[0] === "Valor cuota")).toBe(true);
  });
});

describe("servicio de cierre mensual: inmutabilidad, permisos, auditoría y One Sheet", () => {
  it("impide editar un cierre aprobado y exige un ajuste auditado conservando intacto el original", async () => {
    const { repo, cierres, auditoria } = crearRepositorioEnMemoria();
    const servicio = crearServicioCierre(repo, vi.fn());

    // 1. Crear borrador de octubre y aprobarlo
    const borradorOct = await servicio.guardarBorradorCierre(BACKOFFICE_ANDINO, {
      fondoId: "fnd-and-01",
      mes: "2026-10",
      patrimonioNeto: "1091400.00",
      numeroCuotas: "1000000.00000000",
      observaciones: "Corte octubre",
    });
    expect(borradorOct.estado).toBe("BORRADOR");
    expect(borradorOct.valorCuota).toBe("1.09140000");

    await servicio.aprobarCierre(BACKOFFICE_ANDINO, { cierreId: borradorOct.id });

    // 2. Crear borrador de noviembre, actualizarlo y aprobarlo
    const borradorNov1 = await servicio.guardarBorradorCierre(BACKOFFICE_ANDINO, {
      fondoId: "fnd-and-01",
      mes: "2026-11",
      patrimonioNeto: "1100000.00",
      numeroCuotas: "1000000",
    });
    const borradorNov2 = await servicio.guardarBorradorCierre(BACKOFFICE_ANDINO, {
      fondoId: "fnd-and-01",
      mes: "2026-11",
      patrimonioNeto: "1101000.00",
      numeroCuotas: "1000000",
    });
    expect(borradorNov2.id).toBe(borradorNov1.id);
    expect(borradorNov2.valorCuota).toBe("1.10100000");

    const aprobadoNov = await servicio.aprobarCierre(BACKOFFICE_ANDINO, {
      cierreId: borradorNov2.id,
    });
    expect(aprobadoNov.estado).toBe("APROBADO");
    expect(aprobadoNov.variacionMensualPorcentaje).toBe("0.88");

    // 3. Intentar sobrescribir el cierre aprobado -> 409 CONFLICT
    await expect(
      servicio.guardarBorradorCierre(BACKOFFICE_ANDINO, {
        fondoId: "fnd-and-01",
        mes: "2026-11",
        patrimonioNeto: "1200000.00",
        numeroCuotas: "1000000",
      }),
    ).rejects.toMatchObject({ codigo: "CONFLICTO", statusHttp: 409 });

    // 4. Intentar aprobar nuevamente -> 409 CONFLICT
    await expect(
      servicio.aprobarCierre(BACKOFFICE_ANDINO, { cierreId: aprobadoNov.id }),
    ).rejects.toMatchObject({ codigo: "CONFLICTO", statusHttp: 409 });

    // 5. Intentar ajuste sin motivo válido -> 400 VALIDACION
    await expect(
      servicio.registrarAjusteCierre(BACKOFFICE_ANDINO, {
        cierreOrigenId: aprobadoNov.id,
        patrimonioNeto: "1102000.00",
        numeroCuotas: "1000000",
        motivoAjuste: "error",
      }),
    ).rejects.toMatchObject({ codigo: "VALIDACION", statusHttp: 400 });

    // 6. Registrar ajuste auditado válido
    const ajusteV2 = await servicio.registrarAjusteCierre(BACKOFFICE_ANDINO, {
      cierreOrigenId: aprobadoNov.id,
      patrimonioNeto: "1102000.00",
      numeroCuotas: "1000000",
      motivoAjuste: "Actualización de valorización por factura de custodia recibida",
    });

    expect(ajusteV2.estado).toBe("AJUSTE");
    expect(ajusteV2.version).toBe(2);
    expect(ajusteV2.cierreOrigenId).toBe(aprobadoNov.id);
    expect(ajusteV2.valorCuota).toBe("1.10200000");
    expect(ajusteV2.variacionMensualPorcentaje).toBe("0.97");

    // 7. El cierre aprobado original permanece completamente intacto
    const originalEnDb = cierres.find((c) => c.id === aprobadoNov.id);
    expect(originalEnDb?.estado).toBe("APROBADO");
    expect(originalEnDb?.version).toBe(1);
    expect(originalEnDb?.patrimonioNeto.toFixed(2)).toBe("1101000.00");
    expect(originalEnDb?.valorCuota.toFixed(8)).toBe("1.10100000");

    // 8. Todas las acciones quedaron auditadas
    expect(auditoria.map((a) => a.action)).toEqual([
      "CIERRE_BORRADOR_GUARDADO",
      "CIERRE_APROBADO",
      "CIERRE_BORRADOR_GUARDADO",
      "CIERRE_BORRADOR_GUARDADO",
      "CIERRE_APROBADO",
      "CIERRE_AJUSTE_CREADO",
    ]);
    expect(auditoria[5]?.metadata.cierreOrigenId).toBe(aprobadoNov.id);
  });

  it("impone autorización por rol y fondo asignado", async () => {
    const { repo } = crearRepositorioEnMemoria();
    const servicio = crearServicioCierre(repo, vi.fn());

    await expect(servicio.listarFondosParaCierre(null)).rejects.toMatchObject({
      codigo: "NO_AUTENTICADO",
      statusHttp: 401,
    });
    await expect(servicio.listarFondosParaCierre(INVERSIONES)).rejects.toMatchObject({
      codigo: "NO_AUTORIZADO",
      statusHttp: 403,
    });
    await expect(servicio.listarFondosParaCierre(INVERSIONISTA)).rejects.toMatchObject({
      codigo: "NO_AUTORIZADO",
      statusHttp: 403,
    });

    const fondosBo = await servicio.listarFondosParaCierre(BACKOFFICE_ANDINO);
    expect(fondosBo.map((f) => f.id)).toEqual(["fnd-and-01"]);

    await expect(
      servicio.guardarBorradorCierre(BACKOFFICE_ANDINO, {
        fondoId: "fnd-pac-02",
        mes: "2026-11",
        patrimonioNeto: "500000.00",
        numeroCuotas: "500000",
      }),
    ).rejects.toMatchObject({ codigo: "NO_AUTORIZADO", statusHttp: 403 });

    const fondosAdmin = await servicio.listarFondosParaCierre(ADMIN);
    expect(fondosAdmin).toHaveLength(2);
  });

  it("guarda flujo mensual y genera borrador de One Sheet invocando guardarBorradorOneSheet y auditando", async () => {
    const { repo, auditoria } = crearRepositorioEnMemoria();
    const guardarOneSheetMock = vi.fn().mockResolvedValue({
      id: "rep-nov-2026",
      fondoId: "fnd-and-01",
      mes: "2026-11",
      resumenEjecutivo: "ok",
      indicadoresJson: {},
      estado: "BORRADOR",
      publicadoPorId: null,
      publicadoPorCorreo: null,
      publicadoEn: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const servicio = crearServicioCierre(repo, guardarOneSheetMock);

    const cierre = await servicio.guardarBorradorCierre(ADMIN, {
      fondoId: "fnd-and-01",
      mes: "2026-11",
      patrimonioNeto: "1630960.00",
      numeroCuotas: "1480000",
    });
    const aprobado = await servicio.aprobarCierre(ADMIN, { cierreId: cierre.id });

    const flujo = await servicio.guardarFlujoMensual(ADMIN, {
      fondoId: "fnd-and-01",
      mes: "2026-11",
      flujoProyectado: "150000.00",
      flujoReal: "117000.00",
      comentario: "Noviembre quedó bajo lo proyectado por menor preventa en el mes.",
    });
    expect(flujo.desviacionPorcentaje).toBe("-22.00");
    expect(flujo.comparativa).toBe("bajo");

    const res = await servicio.generarOneSheetDesdeCierre(ADMIN, { cierreId: aprobado.id });
    expect(guardarOneSheetMock).toHaveBeenCalledTimes(1);
    expect(guardarOneSheetMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        fondoId: "fnd-and-01",
        mes: "2026-11",
      }),
    );
    expect(res.reporteId).toBe("rep-nov-2026");
    expect(res.enlaceOneSheet).toBe("/backoffice/one-sheet?fondoId=fnd-and-01&mes=2026-11");
    expect(res.cierre.oneSheetReporteId).toBe("rep-nov-2026");

    expect(auditoria.map((a) => a.action)).toContain("FLUJO_MENSUAL_GUARDADO");
    expect(auditoria.map((a) => a.action)).toContain("CIERRE_ONESHEET_GENERADO");
  });
});
