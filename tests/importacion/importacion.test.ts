import fs from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorImportacion,
  confirmarImportacion,
  leerTrackerExcel,
  previsualizarImportacion,
  validarFilasImportacion,
  type AporteRegistro,
  type FondoReferencia,
  type ParticipeRegistro,
  type RegistroAuditoriaImportacion,
  type RepositorioImportacion,
  type SuscripcionRegistro,
  type TxImportacion,
  type ValorCuotaRegistro,
} from "../../src/server/importacion";

const D = (v: string) => new Prisma.Decimal(v);
const F = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const FIXTURE_PATH = path.resolve(import.meta.dirname, "..", "fixtures", "tracker-ficticio.xlsx");

const FONDOS_BASE: FondoReferencia[] = [
  { id: "fnd-and-01", codigo: "FND-AND-01", nombre: "Fondo Andino Renta Fija I", moneda: "PEN" },
  {
    id: "fnd-pac-02",
    codigo: "FND-PAC-02",
    nombre: "Fondo Pacífico Inmobiliario II",
    moneda: "USD",
  },
  {
    id: "fnd-cor-01",
    codigo: "FND-COR-01",
    nombre: "Fondo Cordillera Empresarial I",
    moneda: "USD",
  },
];

function crearUsuario(parcial: Partial<UsuarioAcceso> & Pick<UsuarioAcceso, "rol">): UsuarioAcceso {
  return {
    id: `usr-${parcial.rol.toLowerCase()}`,
    email: `${parcial.rol.toLowerCase()}@ejemplo.pe`,
    nombre: `Usuario ${parcial.rol}`,
    twoFactorEnabled: true,
    asignaciones: [],
    ...parcial,
  };
}

class RepositorioMemoria implements RepositorioImportacion {
  fondos: FondoReferencia[];
  participes: ParticipeRegistro[];
  valoresCuota: ValorCuotaRegistro[];
  suscripciones: SuscripcionRegistro[];
  aportes: AporteRegistro[];
  auditorias: RegistroAuditoriaImportacion[];
  private seq = 1;
  fallarDespuesDeCrearAportes?: number;

  constructor(opciones?: {
    fondos?: FondoReferencia[];
    participes?: ParticipeRegistro[];
    valoresCuota?: ValorCuotaRegistro[];
    suscripciones?: SuscripcionRegistro[];
    aportes?: AporteRegistro[];
  }) {
    this.fondos = [...(opciones?.fondos ?? FONDOS_BASE)];
    this.participes = [...(opciones?.participes ?? [])];
    this.valoresCuota = [...(opciones?.valoresCuota ?? [])];
    this.suscripciones = [...(opciones?.suscripciones ?? [])];
    this.aportes = [...(opciones?.aportes ?? [])];
    this.auditorias = [];
  }

  private nextId(prefijo: string): string {
    const id = `${prefijo}-${this.seq}`;
    this.seq += 1;
    return id;
  }

  async listarFondos(): Promise<FondoReferencia[]> {
    return this.fondos.map((f) => ({ ...f }));
  }

  private clonarEstado() {
    return {
      participes: this.participes.map((p) => ({ ...p })),
      valoresCuota: this.valoresCuota.map((v) => ({
        ...v,
        fecha: new Date(v.fecha.getTime()),
        valor: new Prisma.Decimal(v.valor),
      })),
      suscripciones: this.suscripciones.map((s) => ({
        ...s,
        fecha: new Date(s.fecha.getTime()),
        montoComprometido: new Prisma.Decimal(s.montoComprometido),
        cuotas: new Prisma.Decimal(s.cuotas),
      })),
      aportes: this.aportes.map((a) => ({
        ...a,
        fecha: new Date(a.fecha.getTime()),
        monto: new Prisma.Decimal(a.monto),
        cuotasEmitidas: new Prisma.Decimal(a.cuotasEmitidas),
        valorCuotaUsado: new Prisma.Decimal(a.valorCuotaUsado),
      })),
      auditorias: this.auditorias.map((au) => structuredClone(au)),
      seq: this.seq,
    };
  }

  async ejecutarEnTransaccion<T>(fn: (tx: TxImportacion) => Promise<T>): Promise<T> {
    const snapshot = this.clonarEstado();
    let aportesCreadosEnTx = 0;

    const tx: TxImportacion = {
      buscarParticipePorCorreo: async (correo) => {
        const encontrado = this.participes.find((p) => p.correo === correo);
        return encontrado ? { ...encontrado } : null;
      },
      crearParticipe: async (datos) => {
        const registro: ParticipeRegistro = { id: this.nextId("prt"), ...datos };
        this.participes.push(registro);
        return { ...registro };
      },
      actualizarParticipe: async (id, datos) => {
        const idx = this.participes.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error("Partícipe no encontrado");
        const actualizado: ParticipeRegistro = { ...this.participes[idx]!, ...datos };
        this.participes[idx] = actualizado;
        return { ...actualizado };
      },

      buscarValorCuota: async (fondoId, fecha) => {
        const encontrado = this.valoresCuota.find(
          (v) =>
            v.fondoId === fondoId &&
            v.fecha.toISOString().slice(0, 10) === fecha.toISOString().slice(0, 10),
        );
        return encontrado ? { ...encontrado } : null;
      },
      crearValorCuota: async (datos) => {
        const registro: ValorCuotaRegistro = { id: this.nextId("vc"), ...datos };
        this.valoresCuota.push(registro);
        return { ...registro };
      },
      actualizarValorCuota: async (id, datos) => {
        const idx = this.valoresCuota.findIndex((v) => v.id === id);
        if (idx === -1) throw new Error("Valor cuota no encontrado");
        const actualizado: ValorCuotaRegistro = { ...this.valoresCuota[idx]!, ...datos };
        this.valoresCuota[idx] = actualizado;
        return { ...actualizado };
      },

      buscarSuscripcion: async (participeId, fondoId) => {
        const encontrado = this.suscripciones.find(
          (s) => s.participeId === participeId && s.fondoId === fondoId,
        );
        return encontrado ? { ...encontrado } : null;
      },
      crearSuscripcion: async (datos) => {
        const registro: SuscripcionRegistro = { id: this.nextId("sus"), ...datos };
        this.suscripciones.push(registro);
        return { ...registro };
      },
      actualizarSuscripcion: async (id, datos) => {
        const idx = this.suscripciones.findIndex((s) => s.id === id);
        if (idx === -1) throw new Error("Suscripción no encontrada");
        const actualizado: SuscripcionRegistro = { ...this.suscripciones[idx]!, ...datos };
        this.suscripciones[idx] = actualizado;
        return { ...actualizado };
      },

      buscarAporte: async (suscripcionId, fecha) => {
        const encontrado = this.aportes.find(
          (a) =>
            a.suscripcionId === suscripcionId &&
            a.fecha.toISOString().slice(0, 10) === fecha.toISOString().slice(0, 10),
        );
        return encontrado ? { ...encontrado } : null;
      },
      crearAporte: async (datos) => {
        aportesCreadosEnTx += 1;
        if (
          this.fallarDespuesDeCrearAportes !== undefined &&
          aportesCreadosEnTx > this.fallarDespuesDeCrearAportes
        ) {
          throw new Error("Falla simulada a mitad de la transacción");
        }
        const registro: AporteRegistro = { id: this.nextId("apo"), ...datos };
        this.aportes.push(registro);
        return { ...registro };
      },
      listarAportesDeSuscripcion: async (suscripcionId) => {
        return this.aportes
          .filter((a) => a.suscripcionId === suscripcionId)
          .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
          .map((a) => ({ ...a }));
      },

      registrarAuditoria: async (datos) => {
        this.auditorias.push(structuredClone(datos));
      },
    };

    try {
      return await fn(tx);
    } catch (error) {
      // Rollback completo del estado en memoria
      this.participes = snapshot.participes;
      this.valoresCuota = snapshot.valoresCuota;
      this.suscripciones = snapshot.suscripciones;
      this.aportes = snapshot.aportes;
      this.auditorias = snapshot.auditorias;
      this.seq = snapshot.seq;
      throw error;
    }
  }
}

async function crearBufferExcel(encabezados: string[], filas: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Datos");
  ws.addRow(encabezados);
  for (const fila of filas) {
    ws.addRow(fila);
  }
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

const ENCABEZADOS_BASE = [
  "Código Fondo",
  "Correo Partícipe",
  "Nombre Partícipe",
  "Tipo Persona",
  "Documento Enmascarado",
  "Fecha",
  "Moneda",
  "Monto Aporte",
  "Valor Cuota",
  "Cuotas Emitidas",
];

describe("importación del tracker de cuotas desde Excel", () => {
  it("lee y valida el fixture ficticio real con precisión Decimal, fórmulas y cálculo automático", async () => {
    const buffer = fs.readFileSync(FIXTURE_PATH);
    const lectura = await leerTrackerExcel(buffer);

    expect(lectura.nombreHoja).toBe("Tracker Cuotas");
    expect(lectura.columnasFaltantes).toEqual([]);
    expect(lectura.filas).toHaveLength(8);

    const validacion = validarFilasImportacion(lectura, FONDOS_BASE);
    expect(validacion.filasConError).toEqual([]);
    expect(validacion.filasValidas).toHaveLength(8);
    expect(validacion.resumen.participesUnicos).toBe(5);
    expect(validacion.resumen.fondosInvolucrados).toEqual([
      "FND-AND-01",
      "FND-COR-01",
      "FND-PAC-02",
    ]);

    const pen = validacion.resumen.montoTotalPorMoneda.find((m) => m.moneda === "PEN");
    const usd = validacion.resumen.montoTotalPorMoneda.find((m) => m.moneda === "USD");
    expect(pen?.monto.toFixed(2)).toBe("115000.00");
    expect(usd?.monto.toFixed(2)).toBe("163000.00");

    // Fila 2 (inversionista@ejemplo.pe) no trae cuotas -> calculadas automáticamente
    const filaAuto = validacion.filasValidas.find((f) => f.numeroFila === 2);
    expect(filaAuto?.cuotasCalculadas).toBe(true);
    expect(filaAuto?.cuotasEmitidas.toFixed(8)).toBe("219.58717611");

    // Fila 3 trae fórmula Excel =H3/I3 resuelta
    const filaFormula = validacion.filasValidas.find((f) => f.numeroFila === 3);
    expect(filaFormula?.cuotasCalculadas).toBe(false);
    expect(filaFormula?.cuotasEmitidas.toFixed(8)).toBe("351.33948177");

    // Fila 4 trae fecha como texto YYYY-MM-DD
    const filaTextoFecha = validacion.filasValidas.find((f) => f.numeroFila === 4);
    expect(filaTextoFecha?.fechaIso).toBe("2026-12-20");

    // Suma exacta de las 8 cuotas emitidas
    const sumaEsperada = validacion.filasValidas
      .reduce((acc, item) => acc.add(item.cuotasEmitidas), D("0"))
      .toFixed(8);
    expect(validacion.resumen.cuotasTotales.toFixed(8)).toBe(sumaEsperada);
    expect(sumaEsperada).toBe("2435.52753291");
  });

  it("admite alias alternativos de columnas, hipervínculos y omisión de cuotasEmitidas", async () => {
    const buffer = await crearBufferExcel(
      [
        "cod_fondo",
        "email",
        "participe",
        "persona",
        "doc",
        "fecha_aporte",
        "divisa",
        "importe",
        "vc",
      ],
      [
        [
          "fnd-and-01",
          { text: "ana.prueba@ejemplo.pe", hyperlink: "mailto:ana.prueba@ejemplo.pe" },
          "Ana Prueba Ríos",
          "Persona natural",
          "DNI ····1010",
          "15/12/2026",
          "S/",
          "10,000.50",
          100.5,
        ],
      ],
    );

    const lectura = await leerTrackerExcel(buffer);
    expect(lectura.columnasFaltantes).toEqual([]);

    const validacion = validarFilasImportacion(lectura, FONDOS_BASE);
    expect(validacion.filasConError).toEqual([]);
    expect(validacion.filasValidas).toHaveLength(1);
    const fila = validacion.filasValidas[0]!;
    expect(fila.codigoFondo).toBe("FND-AND-01");
    expect(fila.correoParticipe).toBe("ana.prueba@ejemplo.pe");
    expect(fila.tipoPersona).toBe("NATURAL");
    expect(fila.fechaIso).toBe("2026-12-15");
    expect(fila.moneda).toBe("PEN");
    expect(fila.montoAporte.toFixed(2)).toBe("10000.50");
    expect(fila.cuotasCalculadas).toBe(true);
    expect(fila.cuotasEmitidas.toFixed(8)).toBe("99.50746269");
  });

  it("detecta los cuatro motivos principales de error y validaciones adicionales", async () => {
    const buffer = await crearBufferExcel(ENCABEZADOS_BASE, [
      // Fila 2: Fondo inexistente
      [
        "FND-NO-EXISTE",
        "uno@ejemplo.pe",
        "Uno Test",
        "NATURAL",
        "DNI ····1111",
        "2026-12-15",
        "PEN",
        "10000",
        "100",
        "",
      ],
      // Fila 3: Monto no numérico
      [
        "FND-AND-01",
        "dos@ejemplo.pe",
        "Dos Test",
        "NATURAL",
        "DNI ····2222",
        "2026-12-15",
        "PEN",
        "diez mil",
        "100",
        "",
      ],
      // Fila 4: Moneda faltante
      [
        "FND-AND-01",
        "tres@ejemplo.pe",
        "Tres Test",
        "NATURAL",
        "DNI ····3333",
        "2026-12-15",
        "",
        "10000",
        "100",
        "",
      ],
      // Fila 5: Moneda incompatible con el fondo (USD en fondo PEN)
      [
        "FND-AND-01",
        "cuatro@ejemplo.pe",
        "Cuatro Test",
        "NATURAL",
        "DNI ····4444",
        "2026-12-15",
        "USD",
        "10000",
        "100",
        "",
      ],
      // Fila 6: Válida base para pruebas de duplicado
      [
        "FND-AND-01",
        "cinco@ejemplo.pe",
        "Cinco Original",
        "NATURAL",
        "DNI ····5555",
        "2026-12-15",
        "PEN",
        "20000",
        "100",
        "200",
      ],
      // Fila 7: Partícipe duplicado con nombre contradictorio
      [
        "FND-PAC-02",
        "cinco@ejemplo.pe",
        "Cinco Contradictorio",
        "NATURAL",
        "DNI ····5555",
        "2026-12-16",
        "USD",
        "10000",
        "100",
        "100",
      ],
      // Fila 8: Misma combinación partícipe + fondo + fecha con monto inconsistente
      [
        "FND-AND-01",
        "cinco@ejemplo.pe",
        "Cinco Original",
        "NATURAL",
        "DNI ····5555",
        "2026-12-15",
        "PEN",
        "25000",
        "100",
        "250",
      ],
      // Fila 9: Fecha inválida
      [
        "FND-AND-01",
        "seis@ejemplo.pe",
        "Seis Test",
        "NATURAL",
        "DNI ····6666",
        "2026-02-30",
        "PEN",
        "10000",
        "100",
        "",
      ],
      // Fila 10: Valor cuota inválido (error de fórmula Excel)
      [
        "FND-AND-01",
        "siete@ejemplo.pe",
        "Siete Test",
        "NATURAL",
        "DNI ····7777",
        "2026-12-15",
        "PEN",
        "10000",
        { error: "#DIV/0!" },
        "",
      ],
      // Fila 11: Cuotas inconsistentes con monto / valorCuota
      [
        "FND-AND-01",
        "ocho@ejemplo.pe",
        "Ocho Test",
        "NATURAL",
        "DNI ····8888",
        "2026-12-15",
        "PEN",
        "10000",
        "100",
        "500",
      ],
    ]);

    const lectura = await leerTrackerExcel(buffer);
    const validacion = validarFilasImportacion(lectura, FONDOS_BASE);

    expect(validacion.filasValidas).toHaveLength(1);
    expect(validacion.filasValidas[0]?.numeroFila).toBe(6);
    expect(validacion.filasConError).toHaveLength(9);

    const porFila = new Map(validacion.filasConError.map((e) => [e.numeroFila, e]));
    expect(porFila.get(2)?.codigo).toBe("FONDO_INEXISTENTE");
    expect(porFila.get(3)?.codigo).toBe("MONTO_NO_NUMERICO");
    expect(porFila.get(4)?.codigo).toBe("MONEDA_FALTANTE");
    expect(porFila.get(5)?.codigo).toBe("MONEDA_INCOMPATIBLE");
    expect(porFila.get(7)?.codigo).toBe("PARTICIPE_DUPLICADO");
    expect(porFila.get(8)?.codigo).toBe("PARTICIPE_DUPLICADO");
    expect(porFila.get(9)?.codigo).toBe("FECHA_INVALIDA");
    expect(porFila.get(10)?.codigo).toBe("VALOR_CUOTA_INVALIDO");
    expect(porFila.get(11)?.codigo).toBe("CUOTAS_INCONSISTENTES");
  });

  it("valida permisos por rol, segundo factor y asignación de fondos usando puede()", async () => {
    const buffer = fs.readFileSync(FIXTURE_PATH);
    const repo = new RepositorioMemoria();

    const noAutorizados: (UsuarioAcceso | null)[] = [
      null,
      crearUsuario({ rol: "INVERSIONISTA", twoFactorEnabled: false }),
      crearUsuario({
        rol: "INVERSIONES",
        twoFactorEnabled: true,
        asignaciones: [{ fondoId: "fnd-and-01", rol: "INVERSIONES" }],
      }),
      crearUsuario({
        rol: "COMITE",
        twoFactorEnabled: true,
        asignaciones: [{ fondoId: "fnd-and-01", rol: "COMITE" }],
      }),
      crearUsuario({ rol: "BACKOFFICE", twoFactorEnabled: false }),
      crearUsuario({ rol: "ADMIN", twoFactorEnabled: false }),
      // BACKOFFICE sin asignación a los tres fondos del fixture
      crearUsuario({
        rol: "BACKOFFICE",
        twoFactorEnabled: true,
        asignaciones: [{ fondoId: "fnd-and-01", rol: "BACKOFFICE" }],
      }),
    ];

    for (const usuario of noAutorizados) {
      await expect(
        previsualizarImportacion(
          { usuario, buffer, nombreArchivo: "tracker-ficticio.xlsx" },
          { repositorio: repo },
        ),
      ).rejects.toMatchObject({ codigo: "PERMISO_DENEGADO", statusHttp: 403 });

      await expect(
        confirmarImportacion(
          { usuario, buffer, nombreArchivo: "tracker-ficticio.xlsx" },
          { repositorio: repo },
        ),
      ).rejects.toMatchObject({ codigo: "PERMISO_DENEGADO", statusHttp: 403 });
    }

    expect(repo.participes).toHaveLength(0);
    expect(repo.auditorias).toHaveLength(0);

    // BACKOFFICE asignado a todos los fondos involucrados sí puede previsualizar
    const backofficeConFondos = crearUsuario({
      rol: "BACKOFFICE",
      twoFactorEnabled: true,
      asignaciones: FONDOS_BASE.map((f) => ({ fondoId: f.id, rol: "BACKOFFICE" })),
    });
    const preview = await previsualizarImportacion(
      { usuario: backofficeConFondos, buffer, nombreArchivo: "tracker-ficticio.xlsx" },
      { repositorio: repo },
    );
    expect(preview.resumen.totalValidas).toBe(8);
  });

  it("aplica atomicidad todo-o-nada ante errores de validación o fallas transaccionales", async () => {
    const admin = crearUsuario({ rol: "ADMIN", twoFactorEnabled: true });

    // Caso 1: archivo mixto (1 válida + 1 inválida) no inserta nada
    const bufferMixto = await crearBufferExcel(ENCABEZADOS_BASE, [
      [
        "FND-AND-01",
        "valida@ejemplo.pe",
        "Valida Test",
        "NATURAL",
        "DNI ····1234",
        "2026-12-15",
        "PEN",
        "10000",
        "100",
        "100",
      ],
      [
        "FND-NO-EXISTE",
        "mala@ejemplo.pe",
        "Mala Test",
        "NATURAL",
        "DNI ····5678",
        "2026-12-15",
        "PEN",
        "10000",
        "100",
        "100",
      ],
    ]);

    const repo1 = new RepositorioMemoria();
    await expect(
      confirmarImportacion(
        { usuario: admin, buffer: bufferMixto, nombreArchivo: "mixto.xlsx" },
        { repositorio: repo1 },
      ),
    ).rejects.toMatchObject({ codigo: "VALIDACION_FALLIDA", statusHttp: 422 });

    expect(repo1.participes).toHaveLength(0);
    expect(repo1.valoresCuota).toHaveLength(0);
    expect(repo1.suscripciones).toHaveLength(0);
    expect(repo1.aportes).toHaveLength(0);
    expect(repo1.auditorias).toHaveLength(0);

    // Caso 2: falla a mitad de la transacción revierte todos los cambios previos
    const bufferFixture = fs.readFileSync(FIXTURE_PATH);
    const repo2 = new RepositorioMemoria();
    repo2.fallarDespuesDeCrearAportes = 3;

    await expect(
      confirmarImportacion(
        { usuario: admin, buffer: bufferFixture, nombreArchivo: "tracker-ficticio.xlsx" },
        { repositorio: repo2 },
      ),
    ).rejects.toThrow(/Falla simulada/);

    expect(repo2.participes).toHaveLength(0);
    expect(repo2.valoresCuota).toHaveLength(0);
    expect(repo2.suscripciones).toHaveLength(0);
    expect(repo2.aportes).toHaveLength(0);
    expect(repo2.auditorias).toHaveLength(0);
  });

  it("reimporta el mismo archivo dos veces sin duplicar registros y recalcula totales exactamente", async () => {
    const buffer = fs.readFileSync(FIXTURE_PATH);
    const admin = crearUsuario({ rol: "ADMIN", twoFactorEnabled: true });

    // Precargamos prt-01 y sus-001 como en el seed real de Lockbridge
    const repo = new RepositorioMemoria({
      participes: [
        {
          id: "prt-01",
          correo: "inversionista@ejemplo.pe",
          nombre: "Diego Morales Salas",
          tipoPersona: "NATURAL",
          documentoEnmascarado: "DNI ····4821",
        },
      ],
      suscripciones: [
        {
          id: "sus-001",
          participeId: "prt-01",
          fondoId: "fnd-and-01",
          fecha: F("2025-12-31"),
          moneda: "PEN",
          montoComprometido: D("150000.00"),
          cuotas: D("1483.23023390"),
        },
      ],
      aportes: [
        {
          id: "apo-001",
          suscripcionId: "sus-001",
          fecha: F("2025-12-31"),
          moneda: "PEN",
          monto: D("100000.00"),
          cuotasEmitidas: D("1000.00000000"),
          valorCuotaUsado: D("100.00000000"),
        },
        {
          id: "apo-002",
          suscripcionId: "sus-001",
          fecha: F("2026-03-31"),
          moneda: "PEN",
          monto: D("50000.00"),
          cuotasEmitidas: D("483.23023390"),
          valorCuotaUsado: D("103.46000000"),
        },
      ],
    });

    const primera = await confirmarImportacion(
      {
        usuario: admin,
        buffer,
        nombreArchivo: "tracker-ficticio.xlsx",
        ipAddress: "127.0.0.1",
      },
      { repositorio: repo, ahora: () => new Date("2026-12-21T16:00:00.000Z") },
    );

    expect(primera.conteos).toEqual({
      filasProcesadas: 8,
      participesCreados: 4,
      participesActualizados: 0,
      valoresCuotaCreados: 4,
      valoresCuotaActualizados: 0,
      suscripcionesCreadas: 6,
      suscripcionesActualizadas: 1,
      aportesCreados: 8,
      aportesOmitidos: 0,
    });

    expect(repo.participes).toHaveLength(5);
    expect(repo.valoresCuota).toHaveLength(4);
    expect(repo.suscripciones).toHaveLength(7);
    expect(repo.aportes).toHaveLength(10);

    const sus001 = repo.suscripciones.find((s) => s.id === "sus-001")!;
    expect(sus001.montoComprometido.toFixed(2)).toBe("175000.00");
    expect(sus001.cuotas.toFixed(8)).toBe("1702.81741001");
    expect(sus001.fecha.toISOString().slice(0, 10)).toBe("2025-12-31");

    // Carmen tiene 2 aportes en FND-AND-01 (40,000 + 15,000 = 55,000)
    const carmen = repo.participes.find((p) => p.correo === "carmen.villanueva@ejemplo.pe")!;
    const susCarmenAndino = repo.suscripciones.find(
      (s) => s.participeId === carmen.id && s.fondoId === "fnd-and-01",
    )!;
    expect(susCarmenAndino.montoComprometido.toFixed(2)).toBe("55000.00");
    expect(susCarmenAndino.cuotas.toFixed(8)).toBe("482.80311017");

    // Segunda importación del mismo archivo: idempotencia total
    const segunda = await confirmarImportacion(
      { usuario: admin, buffer, nombreArchivo: "tracker-ficticio.xlsx" },
      { repositorio: repo },
    );

    expect(segunda.conteos).toEqual({
      filasProcesadas: 8,
      participesCreados: 0,
      participesActualizados: 0,
      valoresCuotaCreados: 0,
      valoresCuotaActualizados: 0,
      suscripcionesCreadas: 0,
      suscripcionesActualizadas: 0,
      aportesCreados: 0,
      aportesOmitidos: 8,
    });

    expect(repo.participes).toHaveLength(5);
    expect(repo.valoresCuota).toHaveLength(4);
    expect(repo.suscripciones).toHaveLength(7);
    expect(repo.aportes).toHaveLength(10);
    expect(repo.auditorias).toHaveLength(2);
    expect(repo.auditorias[0]?.action).toBe("IMPORTACION_TRACKER_CUOTAS");
    expect(repo.auditorias[0]?.entityType).toBe("ImportacionExcel");
    expect(repo.auditorias[0]?.metadata.conteos.aportesCreados).toBe(8);
    expect(repo.auditorias[1]?.metadata.conteos.aportesOmitidos).toBe(8);
  });

  it("rechaza buffers vacíos o corruptos y reporta columnas faltantes", async () => {
    await expect(leerTrackerExcel(Buffer.alloc(0))).rejects.toBeInstanceOf(ErrorImportacion);
    await expect(leerTrackerExcel(Buffer.from("no soy un zip xlsx"))).rejects.toMatchObject({
      codigo: "ARCHIVO_INVALIDO",
      statusHttp: 400,
    });

    const bufferIncompleto = await crearBufferExcel(
      ["Código Fondo", "Moneda"],
      [["FND-AND-01", "PEN"]],
    );
    const lectura = await leerTrackerExcel(bufferIncompleto);
    expect(lectura.columnasFaltantes.length).toBeGreaterThan(0);
    expect(lectura.columnasFaltantes).toContain("correoParticipe");
    expect(lectura.columnasFaltantes).toContain("montoAporte");
  });
});
