import fs from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  SEED_ABONOS,
  SEED_APORTES,
  SEED_CUENTAS_BANCARIAS,
  SEED_FONDOS,
  SEED_MOVIMIENTOS_BANCARIOS,
  SEED_OPERACIONES,
  SEED_PARTICIPES,
  SEED_SUSCRIPCIONES,
  SEED_VALORES_CUOTA,
} from "../../prisma/seed-data";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

const NOMBRES_PROHIBIDOS = /prospera|ecominerals|eco\s*gold/i;
const FRASES_PROHIBIDAS =
  /fondos?\s+privados?|no\s+supervisad[oa]|oferta\s+privada|rentabilidad\s+garantizada|sin\s+riesgo|inversi[oó]n\s+segura|capital\s+protegido|\basamblea\b/i;

describe("datos ficticios del seed de fondos", () => {
  it("contiene exactamente 5 fondos con códigos únicos y nombres permitidos", () => {
    expect(SEED_FONDOS).toHaveLength(5);
    const codigos = new Set(SEED_FONDOS.map((f) => f.codigo));
    expect(codigos.size).toBe(5);

    const monedas = new Set(SEED_FONDOS.map((f) => f.moneda));
    expect(monedas.has("PEN")).toBe(true);
    expect(monedas.has("USD")).toBe(true);

    const rentas = new Set(SEED_FONDOS.map((f) => f.tipoRenta));
    expect(rentas.has("FIJA")).toBe(true);
    expect(rentas.has("VARIABLE")).toBe(true);

    for (const fondo of SEED_FONDOS) {
      expect(fondo.nombre).not.toMatch(NOMBRES_PROHIBIDOS);
      expect(fondo.nombre).not.toMatch(FRASES_PROHIBIDAS);
    }
  });

  it("contiene 30 partícipes @ejemplo.pe con documentos enmascarados incluyendo inversionista@ejemplo.pe", () => {
    expect(SEED_PARTICIPES).toHaveLength(30);
    const correos = new Set(SEED_PARTICIPES.map((p) => p.correo));
    expect(correos.size).toBe(30);
    expect(correos.has("inversionista@ejemplo.pe")).toBe(true);

    for (const participe of SEED_PARTICIPES) {
      expect(participe.correo.endsWith("@ejemplo.pe")).toBe(true);
      if (participe.tipoPersona === "NATURAL") {
        expect(participe.documentoEnmascarado).toMatch(/^DNI ····\d{4}$/);
      } else {
        expect(participe.documentoEnmascarado).toMatch(/^RUC 20······\d{3}$/);
      }
      expect(participe.nombre).not.toMatch(NOMBRES_PROHIBIDOS);
    }
  });

  it("mantiene cuentas bancarias enmascaradas y los 4 tipos de operación", () => {
    expect(SEED_CUENTAS_BANCARIAS.length).toBeGreaterThanOrEqual(5);
    const fondosIds = new Set(SEED_FONDOS.map((f) => f.id));

    for (const cuenta of SEED_CUENTAS_BANCARIAS) {
      expect(fondosIds.has(cuenta.fondoId)).toBe(true);
      expect(cuenta.numeroEnmascarado).toMatch(/···\d{4}$/);
    }

    const tiposOp = new Set(SEED_OPERACIONES.map((o) => o.tipo));
    expect(tiposOp).toEqual(
      new Set([
        "PRESTAMO",
        "TITULIZACION_VARIABLE_CASCADA",
        "TITULIZACION_VARIABLE_PURA",
        "TITULIZACION_FIJA",
      ]),
    );

    for (const op of SEED_OPERACIONES) {
      const fondo = SEED_FONDOS.find((f) => f.id === op.fondoId);
      expect(fondo).toBeDefined();
      expect(op.moneda).toBe(fondo?.moneda);
      expect(op.nombre).not.toMatch(NOMBRES_PROHIBIDOS);
    }
  });

  it("incluye exactamente 12 meses de ValorCuota únicos por fondo", () => {
    expect(SEED_VALORES_CUOTA).toHaveLength(60);

    for (const fondo of SEED_FONDOS) {
      const serie = SEED_VALORES_CUOTA.filter((vc) => vc.fondoId === fondo.id);
      expect(serie).toHaveLength(12);
      const fechasUnicas = new Set(serie.map((vc) => vc.fecha.toISOString()));
      expect(fechasUnicas.size).toBe(12);
      for (const vc of serie) {
        expect(vc.moneda).toBe(fondo.moneda);
        expect(new Prisma.Decimal(vc.valor).gt(0)).toBe(true);
      }
    }
  });

  it("mantiene coherencia exacta entre ValorCuota, cuotasEmitidas y Suscripcion.cuotas", () => {
    const vcMap = new Map(
      SEED_VALORES_CUOTA.map((vc) => [`${vc.fondoId}|${vc.fecha.toISOString().slice(0, 10)}`, vc]),
    );
    const fondoMap = new Map(SEED_FONDOS.map((f) => [f.id, f]));

    for (const sus of SEED_SUSCRIPCIONES) {
      const fondo = fondoMap.get(sus.fondoId);
      expect(fondo).toBeDefined();
      expect(sus.moneda).toBe(fondo?.moneda);

      const aportesSus = SEED_APORTES.filter((a) => a.suscripcionId === sus.id);
      expect(aportesSus.length).toBeGreaterThanOrEqual(1);

      let sumaCuotas = new Prisma.Decimal(0);
      for (const apo of aportesSus) {
        expect(apo.moneda).toBe(sus.moneda);
        const claveVc = `${sus.fondoId}|${apo.fecha.toISOString().slice(0, 10)}`;
        const vc = vcMap.get(claveVc);
        expect(vc).toBeDefined();
        expect(apo.valorCuotaUsado).toBe(vc?.valor);

        const cuotasEsperadas = new Prisma.Decimal(apo.monto)
          .div(new Prisma.Decimal(apo.valorCuotaUsado))
          .toDecimalPlaces(8, MODO_REDONDEO);

        expect(new Prisma.Decimal(apo.cuotasEmitidas).toFixed(8)).toBe(cuotasEsperadas.toFixed(8));
        sumaCuotas = sumaCuotas.add(cuotasEsperadas);
      }

      expect(new Prisma.Decimal(sus.cuotas).toFixed(8)).toBe(
        sumaCuotas.toDecimalPlaces(8, MODO_REDONDEO).toFixed(8),
      );
    }
  });

  it("asegura que inversionista@ejemplo.pe combine PEN/USD y FIJA/VARIABLE en al menos 3 suscripciones", () => {
    const demo = SEED_PARTICIPES.find((p) => p.correo === "inversionista@ejemplo.pe");
    expect(demo).toBeDefined();

    const suscripcionesDemo = SEED_SUSCRIPCIONES.filter((s) => s.participeId === demo?.id);
    expect(suscripcionesDemo.length).toBeGreaterThanOrEqual(3);

    const fondosDemo = suscripcionesDemo.map((s) => SEED_FONDOS.find((f) => f.id === s.fondoId));
    expect(new Set(fondosDemo.map((f) => f?.moneda))).toEqual(new Set(["PEN", "USD"]));
    expect(new Set(fondosDemo.map((f) => f?.tipoRenta))).toEqual(new Set(["FIJA", "VARIABLE"]));
  });

  it("incluye abonos pagados, programados y movimientos bancarios conciliados y pendientes", () => {
    const estados = new Set(SEED_ABONOS.map((a) => a.estado));
    expect(estados.has("PAGADO")).toBe(true);
    expect(estados.has("PROGRAMADO")).toBe(true);
    expect(estados.has("ANULADO")).toBe(true);

    const tiposPagados = new Set(
      SEED_ABONOS.filter((a) => a.estado === "PAGADO").map((a) => a.tipo),
    );
    expect(tiposPagados).toEqual(new Set(["INTERES", "DIVIDENDO", "CAPITAL"]));

    const fechaCorte = new Date("2026-11-30T00:00:00.000Z");
    const futuros = SEED_ABONOS.filter(
      (a) => a.estado === "PROGRAMADO" && a.fechaProgramada.getTime() > fechaCorte.getTime(),
    );
    expect(futuros.length).toBeGreaterThan(0);

    const conAporte = SEED_MOVIMIENTOS_BANCARIOS.filter((m) => m.aporteId !== null);
    const conAbono = SEED_MOVIMIENTOS_BANCARIOS.filter((m) => m.abonoId !== null);
    const pendientes = SEED_MOVIMIENTOS_BANCARIOS.filter(
      (m) => m.aporteId === null && m.abonoId === null,
    );

    expect(conAporte.length).toBe(SEED_APORTES.length);
    expect(conAbono.length).toBe(SEED_ABONOS.filter((a) => a.estado === "PAGADO").length);
    expect(pendientes.length).toBeGreaterThan(0);

    for (const mov of conAporte) {
      expect(new Prisma.Decimal(mov.monto).gt(0)).toBe(true);
      expect(mov.abonoId).toBeNull();
    }
    for (const mov of conAbono) {
      expect(new Prisma.Decimal(mov.monto).lt(0)).toBe(true);
      expect(mov.aporteId).toBeNull();
    }
  });

  it("evita vocabulario prohibido en los archivos creados del módulo", () => {
    const archivos = [
      path.join(repoRoot, "prisma", "seed-data.ts"),
      path.join(repoRoot, "prisma", "seed.ts"),
      path.join(repoRoot, "src", "lib", "fondos", "types.ts"),
      path.join(repoRoot, "src", "lib", "fondos", "calculos.ts"),
      path.join(repoRoot, "src", "server", "fondos", "consultas.ts"),
    ];

    for (const archivo of archivos) {
      const contenido = fs.readFileSync(archivo, "utf8");
      expect(contenido, archivo).not.toMatch(NOMBRES_PROHIBIDOS);
      expect(contenido, archivo).not.toMatch(FRASES_PROHIBIDAS);
    }
  });
});
