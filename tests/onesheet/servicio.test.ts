import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import { crearIndicadoresPorDefecto } from "../../src/lib/onesheet";
import {
  crearServicioOneSheet,
  ErrorOneSheet,
  type FondoCompletoOneSheet,
  type ReporteMensualRegistro,
  type RepositorioOneSheet,
} from "../../src/server/onesheet";

const D = (v: string) => new Prisma.Decimal(v);
const F = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

interface AuditEventoFake {
  action: string;
  entityType: string;
  entityId: string;
  actorId: string;
  actorEmail: string | null;
  metadata: { fondoId: string; mes: string };
}

function crearRepositorioFake() {
  const fondos = new Map<string, FondoCompletoOneSheet>([
    [
      "f1",
      {
        id: "f1",
        codigo: "FND-AND-01",
        nombre: "Fondo Andino Renta Fija I",
        moneda: "PEN",
        tipoRenta: "FIJA",
        estado: "ACTIVO",
        plazoMeses: 36,
        tasaObjetivo: D("14.50"),
        fechaInicio: F("2025-01-15"),
        valoresCuota: [
          { fecha: F("2026-10-31"), valor: D("112.00000000"), moneda: "PEN" },
          { fecha: F("2026-11-30"), valor: D("113.28000000"), moneda: "PEN" },
        ],
        operaciones: [
          {
            id: "op-1",
            nombre: "Préstamo Textil Sur",
            tipo: "PRESTAMO",
            estado: "VIGENTE",
            monto: D("1000000.00"),
            moneda: "PEN",
          },
        ],
        suscripciones: [
          {
            id: "s1",
            participeId: "prt-1",
            participeNombre: "Diego Morales",
            cuotas: D("100.00000000"),
            moneda: "PEN",
            aportes: [{ fecha: F("2026-11-05"), monto: D("10000.00"), moneda: "PEN" }],
            abonos: [
              {
                fechaProgramada: F("2026-11-20"),
                fechaPagada: F("2026-11-20"),
                tipo: "INTERES",
                moneda: "PEN",
                monto: D("450.00"),
                estado: "PAGADO",
              },
            ],
          },
        ],
      },
    ],
    [
      "f2",
      {
        id: "f2",
        codigo: "FND-PAC-02",
        nombre: "Fondo Pacífico II",
        moneda: "USD",
        tipoRenta: "VARIABLE",
        estado: "ACTIVO",
        plazoMeses: 48,
        tasaObjetivo: D("16.20"),
        fechaInicio: F("2025-03-01"),
        valoresCuota: [{ fecha: F("2026-11-30"), valor: D("115.85000000"), moneda: "USD" }],
        operaciones: [],
        suscripciones: [],
      },
    ],
  ]);

  const reportes = new Map<string, ReporteMensualRegistro>();
  const audits: AuditEventoFake[] = [];
  let seq = 1;
  const fechaFija = new Date("2026-12-05T15:00:00.000Z");

  const repo: RepositorioOneSheet = {
    ahora: () => fechaFija,
    async buscarFondoBasicoPorId(fondoId) {
      return fondos.get(fondoId) ?? null;
    },
    async listarFondosBasicos(filtroIds) {
      return Array.from(fondos.values()).filter((f) => !filtroIds || filtroIds.includes(f.id));
    },
    async obtenerFondoCompleto(fondoId) {
      return fondos.get(fondoId) ?? null;
    },
    async buscarReportePorId(reporteId) {
      return reportes.get(reporteId) ?? null;
    },
    async listarReportes({ fondoIds, soloPublicados }) {
      return Array.from(reportes.values())
        .filter((r) => !fondoIds || fondoIds.includes(r.fondoId))
        .filter((r) => !soloPublicados || r.estado === "PUBLICADO")
        .map((r) => {
          const fondo = fondos.get(r.fondoId)!;
          return {
            ...r,
            fondo: {
              id: fondo.id,
              codigo: fondo.codigo,
              nombre: fondo.nombre,
              moneda: fondo.moneda,
              tipoRenta: fondo.tipoRenta,
            },
          };
        });
    },
    async upsertBorrador(input) {
      const existente = Array.from(reportes.values()).find(
        (r) => r.fondoId === input.fondoId && r.mes === input.mes,
      );
      const id = existente?.id ?? `rep-${seq++}`;
      const registro: ReporteMensualRegistro = {
        id,
        fondoId: input.fondoId,
        mes: input.mes,
        resumenEjecutivo: input.resumenEjecutivo,
        indicadoresJson: input.indicadoresJson,
        estado: "BORRADOR",
        publicadoPorId: null,
        publicadoPorCorreo: null,
        publicadoEn: null,
        createdAt: existente?.createdAt ?? fechaFija,
        updatedAt: fechaFija,
      };
      reportes.set(id, registro);
      audits.push({
        action: "ONESHEET_BORRADOR_GUARDADO",
        entityType: "ReporteMensual",
        entityId: id,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        metadata: { fondoId: input.fondoId, mes: input.mes },
      });
      return registro;
    },
    async publicarConAuditoria(input) {
      const actual = reportes.get(input.reporteId)!;
      const actualizado: ReporteMensualRegistro = {
        ...actual,
        estado: "PUBLICADO",
        publicadoPorId: input.actorId,
        publicadoPorCorreo: input.actorEmail,
        publicadoEn: input.publicadoEn,
        updatedAt: input.publicadoEn,
      };
      reportes.set(actualizado.id, actualizado);
      audits.push({
        action: "ONESHEET_PUBLICADO",
        entityType: "ReporteMensual",
        entityId: actualizado.id,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        metadata: { fondoId: input.fondoId, mes: input.mes },
      });
      return actualizado;
    },
    async resolverParticipeYFondos(usuario) {
      if (usuario.id === "u-inv-1") {
        return {
          participeId: "prt-1",
          nombre: "Diego Morales",
          fondosSuscritosIds: ["f1"],
        };
      }
      return null;
    },
  };

  return { repo, audits, reportes };
}

const admin: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const backofficeF1: UsuarioAcceso = {
  id: "u-bo",
  email: "bo@ejemplo.pe",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f1", rol: "BACKOFFICE" }],
};

const inversionistaF1: UsuarioAcceso = {
  id: "u-inv-1",
  email: "inversionista@ejemplo.pe",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "f1", rol: "INVERSIONISTA" }],
};

describe("servicio One Sheet con dependencias inyectadas", () => {
  it("ejecuta flujo borrador -> publicado registrando AuditLog ONESHEET_PUBLICADO", async () => {
    const { repo, audits } = crearRepositorioFake();
    const servicio = crearServicioOneSheet(repo);

    const borrador = await servicio.guardarBorradorOneSheet(backofficeF1, {
      fondoId: "f1",
      mes: "2026-11",
      resumenEjecutivo: "Cierre de noviembre con operaciones al día.",
      indicadoresJson: crearIndicadoresPorDefecto("PEN"),
    });

    expect(borrador.estado).toBe("BORRADOR");
    expect(await servicio.listarReportesPublicadosInversionista(inversionistaF1)).toEqual([]);

    await expect(
      servicio.obtenerDatosOneSheet(borrador.id, { usuario: inversionistaF1 }),
    ).rejects.toMatchObject({ name: ErrorOneSheet.name, codigo: "NO_AUTORIZADO" });

    const publicado = await servicio.publicarOneSheet(backofficeF1, borrador.id);
    expect(publicado.estado).toBe("PUBLICADO");
    expect(publicado.publicadoPorId).toBe("u-bo");
    expect(publicado.publicadoPorCorreo).toBe("bo@ejemplo.pe");
    expect(publicado.publicadoEn?.toISOString()).toBe("2026-12-05T15:00:00.000Z");

    const eventoPublicacion = audits.find((a) => a.action === "ONESHEET_PUBLICADO");
    expect(eventoPublicacion).toEqual({
      action: "ONESHEET_PUBLICADO",
      entityType: "ReporteMensual",
      entityId: borrador.id,
      actorId: "u-bo",
      actorEmail: "bo@ejemplo.pe",
      metadata: { fondoId: "f1", mes: "2026-11" },
    });

    const visibles = await servicio.listarReportesPublicadosInversionista(inversionistaF1);
    expect(visibles.map((r) => r.id)).toEqual([borrador.id]);

    const datos = await servicio.obtenerDatosOneSheet(borrador.id, { usuario: inversionistaF1 });
    expect(datos.miInversion?.participeNombre).toBe("Diego Morales");
    expect(datos.miInversion?.valorActual.monto.toFixed(2)).toBe("11328.00");
    expect(datos.miInversion?.movimientosMes).toHaveLength(2);
  });

  it("impide que BACKOFFICE edite un fondo no asignado y oculta fondos no suscritos al inversionista", async () => {
    const { repo } = crearRepositorioFake();
    const servicio = crearServicioOneSheet(repo);

    await expect(
      servicio.guardarBorradorOneSheet(backofficeF1, {
        fondoId: "f2",
        mes: "2026-11",
        resumenEjecutivo: "Intento sin permiso.",
        indicadoresJson: crearIndicadoresPorDefecto("USD"),
      }),
    ).rejects.toMatchObject({ name: ErrorOneSheet.name, codigo: "NO_AUTORIZADO" });

    const repF2 = await servicio.guardarBorradorOneSheet(admin, {
      fondoId: "f2",
      mes: "2026-11",
      resumenEjecutivo: "Reporte del fondo Pacífico.",
      indicadoresJson: crearIndicadoresPorDefecto("USD"),
    });
    await servicio.publicarOneSheet(admin, repF2.id);

    expect(await servicio.listarReportesPublicadosInversionista(inversionistaF1)).toEqual([]);
    await expect(
      servicio.obtenerDatosOneSheet(repF2.id, { usuario: inversionistaF1 }),
    ).rejects.toMatchObject({ name: ErrorOneSheet.name, codigo: "NO_AUTORIZADO" });
  });
});
