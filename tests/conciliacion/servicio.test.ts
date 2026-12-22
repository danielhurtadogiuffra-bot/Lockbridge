import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  crearServicioConciliacion,
  type ActorConciliacion,
  type CuentaBancariaDb,
  type EntradaAuditoriaConciliacion,
  type FondoResumenDb,
  type MovimientoBancarioDb,
  type RepositorioConciliacion,
} from "../../src/server/conciliacion";
import type {
  RepositorioSuscripcionTx,
  SolicitudConRelacionesDb,
} from "../../src/server/suscripcion/types";

const dec = (v: string) => new Prisma.Decimal(v);
const fecha = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

interface FakeAbono {
  id: string;
  suscripcionId: string;
  fondoId: string;
  moneda: "PEN" | "USD";
  fechaProgramada: Date;
  fechaPagada: Date | null;
  monto: Prisma.Decimal;
  tipo: "INTERES" | "CAPITAL" | "DIVIDENDO";
  estado: "PROGRAMADO" | "PAGADO" | "ANULADO";
  titularNombre: string;
  documentoEnmascarado: string;
}

interface FakeCuota {
  id: string;
  operacionId: string;
  fondoId: string;
  operacionNombre: string;
  originadorRazonSocial: string;
  originadorRuc: string;
  numero: number;
  moneda: "PEN" | "USD";
  fechaVencimiento: Date;
  capital: Prisma.Decimal;
  interes: Prisma.Decimal;
  montoPagado: Prisma.Decimal | null;
  pagadoEn: Date | null;
  referenciaPago: string | null;
  estado: "PENDIENTE" | "PAGADA" | "ATRASADA";
}

interface FakeAporte {
  id: string;
  suscripcionId: string;
  fondoId: string;
  moneda: "PEN" | "USD";
  fecha: Date;
  monto: Prisma.Decimal;
  titularNombre: string;
  documentoEnmascarado: string;
}

function crearEntornoPrueba() {
  const fondos: FondoResumenDb[] = [
    { id: "f1", codigo: "FND-AND-01", nombre: "Fondo Andino I", moneda: "PEN" },
    { id: "f2", codigo: "FND-ALT-01", nombre: "Fondo Altiplano I", moneda: "PEN" },
  ];

  const cuentas: CuentaBancariaDb[] = [
    {
      id: "c1",
      fondoId: "f1",
      banco: "Interbank",
      moneda: "PEN",
      numeroEnmascarado: "Interbank ···8391",
      fondo: fondos[0]!,
    },
    {
      id: "c2",
      fondoId: "f2",
      banco: "Interbank",
      moneda: "PEN",
      numeroEnmascarado: "Interbank ···7280",
      fondo: fondos[1]!,
    },
  ];

  const movimientos: MovimientoBancarioDb[] = [];
  const aportes: FakeAporte[] = [
    {
      id: "apo-1",
      suscripcionId: "sus-1",
      fondoId: "f1",
      moneda: "PEN",
      fecha: fecha("2026-11-28"),
      monto: dec("25000.00"),
      titularNombre: "Ana Torres",
      documentoEnmascarado: "DNI ····1111",
    },
  ];
  const abonos: FakeAbono[] = [
    {
      id: "abn-1",
      suscripcionId: "sus-1",
      fondoId: "f1",
      moneda: "PEN",
      fechaProgramada: fecha("2026-11-27"),
      fechaPagada: null,
      monto: dec("1850.00"),
      tipo: "INTERES",
      estado: "PROGRAMADO",
      titularNombre: "Ana Torres",
      documentoEnmascarado: "DNI ····1111",
    },
  ];
  const cuotas: FakeCuota[] = [
    {
      id: "cuo-1",
      operacionId: "op-1",
      fondoId: "f1",
      operacionNombre: "Mutuo M4",
      originadorRazonSocial: "Metrópoli SAC",
      originadorRuc: "20512345678",
      numero: 14,
      moneda: "PEN",
      fechaVencimiento: fecha("2026-11-20"),
      capital: dec("30000.00"),
      interes: dec("11800.00"),
      montoPagado: null,
      pagadoEn: null,
      referenciaPago: null,
      estado: "PENDIENTE",
    },
  ];
  const solicitudes: SolicitudConRelacionesDb[] = [
    {
      id: "sol-1",
      usuarioId: "u-inv-1",
      participeId: "part-1",
      fondoId: "f1",
      monto: dec("100000.00"),
      moneda: "PEN",
      estado: "PENDIENTE_APORTE",
      cuentaDestinoFondoId: "c1",
      codigoReferenciaAporte: "LB-AND-100K",
      firmadoEn: fecha("2026-11-26"),
      confirmadoPorId: null,
      confirmadoPorCorreo: null,
      confirmadoEn: null,
      suscripcionCreadaId: null,
      aporteCreadoId: null,
      observacionBackoffice: null,
      createdAt: fecha("2026-11-26"),
      updatedAt: fecha("2026-11-26"),
      usuario: {
        id: "u-inv-1",
        name: "Rosa Medina",
        email: "rosa@ejemplo.pe",
        fichaCliente: null,
      },
      participe: {
        id: "part-1",
        usuarioId: "u-inv-1",
        tipoPersona: "NATURAL",
        nombre: "Rosa Medina",
        documentoEnmascarado: "DNI ····2222",
        correo: "rosa@ejemplo.pe",
      },
      fondo: {
        id: "f1",
        codigo: "FND-AND-01",
        nombre: "Fondo Andino I",
        moneda: "PEN",
        tipoRenta: "FIJA",
        estado: "ACTIVO",
        plazoMeses: 24,
        tasaObjetivo: dec("15.00"),
        fichaPublica: null,
        cuentasBancarias: [],
        ultimoValorCuota: dec("1.00000000"),
      },
      cuentaDestinoFondo: null,
      documentosFirmados: [
        "CONTRATO_SUSCRIPCION",
        "DECLARACION_JURADA_PARTICIPE",
        "CONSTANCIA_REGLAMENTO",
      ].map((tipo, i) => ({
        id: `doc-${i}`,
        solicitudId: "sol-1",
        tipo: tipo as SolicitudConRelacionesDb["documentosFirmados"][number]["tipo"],
        proveedor: "SIMULADO",
        referenciaExterna: `ref-${i}`,
        nombreArchivo: `doc-${i}.pdf`,
        mimeType: "application/pdf",
        tamanoBytes: 100,
        ruta: `suscripciones/sol-1/doc-${i}.pdf`,
        hashSha256: "a".repeat(64),
        firmanteNombre: "Rosa Medina",
        firmanteDocumentoEnmascarado: "DNI ····2222",
        firmadoEn: fecha("2026-11-26"),
        ipAddress: null,
        createdAt: fecha("2026-11-26"),
      })),
    },
  ];
  const auditoria: Array<{
    action: string;
    entityType: string;
    entityId: string | null;
    metadata: unknown;
  }> = [];
  const hashesExtracto = new Map<string, Set<string>>();

  const suscripcionTx: RepositorioSuscripcionTx = {
    async crearSolicitud() {
      throw new Error("no usado");
    },
    async buscarSolicitudPorId(id) {
      return solicitudes.find((s) => s.id === id) ?? null;
    },
    async registrarFirmaDocumentosYAvanzar() {
      return false;
    },
    async buscarUltimoValorCuota() {
      return dec("1.25000000");
    },
    async confirmarAporteAtomico(datos) {
      const s = solicitudes.find(
        (x) => x.id === datos.solicitudId && x.estado === "PENDIENTE_APORTE",
      );
      if (!s) return null;
      s.estado = "CONFIRMADA";
      s.confirmadoPorId = datos.confirmadoPorId;
      s.confirmadoPorCorreo = datos.confirmadoPorCorreo;
      s.confirmadoEn = datos.confirmadoEn;
      const susId = `sus-emit-${s.id}`;
      const apoId = `apo-emit-${s.id}`;
      s.suscripcionCreadaId = susId;
      s.aporteCreadoId = apoId;
      aportes.push({
        id: apoId,
        suscripcionId: susId,
        fondoId: datos.fondoId,
        moneda: datos.moneda,
        fecha: datos.fechaAporte,
        monto: datos.monto,
        titularNombre: s.participe.nombre,
        documentoEnmascarado: s.participe.documentoEnmascarado,
      });
      return { suscripcionId: susId, aporteId: apoId };
    },
    async actualizarEstadoSolicitud() {
      return false;
    },
    async registrarAuditoria(entry) {
      auditoria.push({
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata,
      });
    },
  };

  let seq = 1;

  const repo: RepositorioConciliacion = {
    async listarFondosPermitidos(ids) {
      return ids ? fondos.filter((f) => ids.includes(f.id)) : fondos;
    },
    async listarCuentasPorFondos(ids) {
      return cuentas.filter((c) => ids.includes(c.fondoId));
    },
    async buscarCuentaPorId(id) {
      return cuentas.find((c) => c.id === id) ?? null;
    },
    async listarMovimientosPorFondos(ids) {
      return movimientos.filter((m) => ids.includes(m.cuenta.fondoId));
    },
    async listarAportesNoVinculados(ids) {
      return aportes
        .filter((a) => ids.includes(a.fondoId) && !movimientos.some((m) => m.aporteId === a.id))
        .map((a) => ({ ...a }));
    },
    async listarSolicitudesPendientesAporte(ids) {
      return solicitudes
        .filter((s) => ids.includes(s.fondoId) && s.estado === "PENDIENTE_APORTE")
        .map((s) => ({
          id: s.id,
          fondoId: s.fondoId,
          cuentaDestinoFondoId: s.cuentaDestinoFondoId,
          moneda: s.moneda,
          fecha: s.firmadoEn ?? s.createdAt,
          monto: s.monto,
          codigoReferenciaAporte: s.codigoReferenciaAporte,
          titularNombre: s.participe.nombre,
          documentoEnmascarado: s.participe.documentoEnmascarado,
        }));
    },
    async listarAbonosNoVinculados(ids) {
      return abonos
        .filter(
          (a) =>
            ids.includes(a.fondoId) &&
            a.estado !== "ANULADO" &&
            !movimientos.some((m) => m.abonoId === a.id),
        )
        .map((a) => ({ ...a }));
    },
    async listarCuotasNoVinculadas(ids) {
      return cuotas
        .filter(
          (c) => ids.includes(c.fondoId) && !movimientos.some((m) => m.cuotaProyectoId === c.id),
        )
        .map((c) => ({ ...c }));
    },
    async obtenerUltimasCargasPorCuenta() {
      return {};
    },
    async enTransaccion(fn) {
      return fn({
        suscripcionTx,
        async buscarCuentaPorId(id) {
          return cuentas.find((c) => c.id === id) ?? null;
        },
        async existeExtractoConHash(cuentaId, hash) {
          return hashesExtracto.get(cuentaId)?.has(hash) ?? false;
        },
        async insertarMovimientosSinDuplicar(nuevos) {
          let insertados = 0;
          for (const item of nuevos) {
            if (movimientos.some((m) => m.claveDeduplicacion === item.claveDeduplicacion)) {
              continue;
            }
            const cta = cuentas.find((c) => c.id === item.cuentaId)!;
            movimientos.push({
              id: `mov-${seq++}`,
              cuentaId: item.cuentaId,
              fecha: item.fecha,
              descripcion: item.descripcion,
              referenciaBanco: item.referenciaBanco,
              claveDeduplicacion: item.claveDeduplicacion,
              monto: item.monto,
              moneda: item.moneda,
              aporteId: null,
              abonoId: null,
              cuotaProyectoId: null,
              estadoConciliacion: "PENDIENTE",
              categoriaGasto: null,
              notaConciliacion: null,
              conciliadoPorId: null,
              conciliadoPorCorreo: null,
              conciliadoEn: null,
              createdAt: fecha("2026-12-01"),
              cuenta: cta,
              aporte: null,
              abono: null,
              cuotaProyecto: null,
            });
            insertados += 1;
          }
          return insertados;
        },
        async buscarMovimientoPorId(id) {
          return movimientos.find((m) => m.id === id) ?? null;
        },
        async buscarAporteParaConciliar(id) {
          const a = aportes.find((x) => x.id === id);
          if (!a) return null;
          return {
            id: a.id,
            fondoId: a.fondoId,
            moneda: a.moneda,
            monto: a.monto,
            yaVinculado: movimientos.some((m) => m.aporteId === a.id),
          };
        },
        async buscarSolicitudParaConciliar(id) {
          const s = solicitudes.find((x) => x.id === id);
          return s
            ? { id: s.id, fondoId: s.fondoId, moneda: s.moneda, monto: s.monto, estado: s.estado }
            : null;
        },
        async buscarAbonoParaConciliar(id) {
          const a = abonos.find((x) => x.id === id);
          if (!a) return null;
          return {
            id: a.id,
            fondoId: a.fondoId,
            moneda: a.moneda,
            monto: a.monto,
            estado: a.estado,
            yaVinculado: movimientos.some((m) => m.abonoId === a.id),
          };
        },
        async buscarCuotaParaConciliar(id) {
          const c = cuotas.find((x) => x.id === id);
          if (!c) return null;
          return {
            id: c.id,
            operacionId: c.operacionId,
            fondoId: c.fondoId,
            moneda: c.moneda,
            capital: c.capital,
            interes: c.interes,
            referenciaPago: c.referenciaPago,
            estado: c.estado,
            yaVinculado: movimientos.some((m) => m.cuotaProyectoId === c.id),
          };
        },
        async marcarCuotaPagada(datos) {
          const c = cuotas.find((x) => x.id === datos.cuotaId && x.estado !== "PAGADA");
          if (!c) return false;
          c.estado = "PAGADA";
          c.pagadoEn = datos.pagadoEn;
          c.montoPagado = datos.montoPagado;
          c.referenciaPago = datos.referenciaPago;
          return true;
        },
        async marcarMovimientoConciliado(datos) {
          const m = movimientos.find(
            (x) =>
              x.id === datos.movimientoId &&
              x.estadoConciliacion === "PENDIENTE" &&
              x.aporteId === null &&
              x.abonoId === null &&
              x.cuotaProyectoId === null,
          );
          if (!m) return false;
          m.estadoConciliacion = "CONCILIADO";
          m.aporteId = datos.aporteId;
          m.abonoId = datos.abonoId;
          m.cuotaProyectoId = datos.cuotaProyectoId;
          m.notaConciliacion = datos.notaConciliacion;
          m.conciliadoPorId = datos.conciliadoPorId;
          m.conciliadoPorCorreo = datos.conciliadoPorCorreo;
          m.conciliadoEn = datos.conciliadoEn;
          return true;
        },
        async marcarMovimientoGastoBancario(datos) {
          const m = movimientos.find(
            (x) => x.id === datos.movimientoId && x.estadoConciliacion === "PENDIENTE",
          );
          if (!m) return false;
          m.estadoConciliacion = "GASTO_BANCARIO";
          m.categoriaGasto = datos.categoriaGasto;
          m.notaConciliacion = datos.notaConciliacion;
          m.conciliadoPorId = datos.conciliadoPorId;
          m.conciliadoPorCorreo = datos.conciliadoPorCorreo;
          m.conciliadoEn = datos.conciliadoEn;
          return true;
        },
        async registrarAuditoria(entrada: EntradaAuditoriaConciliacion) {
          if (
            entrada.action === "EXTRACTO_BANCARIO_CARGADO" &&
            entrada.entityId &&
            entrada.metadata &&
            typeof entrada.metadata === "object" &&
            "hashArchivoSha256" in entrada.metadata
          ) {
            const set = hashesExtracto.get(entrada.entityId) ?? new Set<string>();
            set.add(String((entrada.metadata as { hashArchivoSha256: string }).hashArchivoSha256));
            hashesExtracto.set(entrada.entityId, set);
          }
          auditoria.push({
            action: entrada.action,
            entityType: entrada.entityType,
            entityId: entrada.entityId,
            metadata: entrada.metadata,
          });
        },
      });
    },
  };

  const servicio = crearServicioConciliacion({
    repositorio: repo,
    ahora: () => new Date("2026-12-01T13:15:00.000Z"),
  });

  const admin: ActorConciliacion = {
    id: "u-admin",
    email: "admin@ejemplo.pe",
    rol: "ADMIN",
    twoFactorEnabled: true,
    asignaciones: [],
  };
  const backofficeF1: ActorConciliacion = {
    id: "u-bo",
    email: "backoffice@ejemplo.pe",
    rol: "BACKOFFICE",
    twoFactorEnabled: true,
    asignaciones: [{ fondoId: "f1", rol: "BACKOFFICE" }],
  };

  return {
    servicio,
    movimientos,
    aportes,
    abonos,
    cuotas,
    solicitudes,
    auditoria,
    admin,
    backofficeF1,
  };
}

describe("servicioConciliacion", () => {
  it("impone permisos 401/403 para roles no autorizados y BACKOFFICE no asignado", async () => {
    const { servicio, backofficeF1 } = crearEntornoPrueba();

    await expect(servicio.listarPanelConciliacion(null)).rejects.toMatchObject({ status: 401 });

    const rolesProhibidos: UsuarioAcceso["rol"][] = [
      "INVERSIONISTA",
      "INVERSIONES",
      "COMITE",
      "EMPRESA",
    ];
    for (const rol of rolesProhibidos) {
      await expect(
        servicio.listarPanelConciliacion({
          id: `u-${rol}`,
          email: `${rol.toLowerCase()}@ejemplo.pe`,
          rol,
          twoFactorEnabled: true,
          asignaciones: [{ fondoId: "f1", rol }],
        }),
      ).rejects.toMatchObject({ status: 403 });
    }

    await expect(
      servicio.listarPanelConciliacion(backofficeF1, { fondoId: "f2" }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      servicio.cargarExtractoCuenta(backofficeF1, {
        cuentaId: "c2",
        nombreArchivo: "extracto.csv",
        buffer: Buffer.from("Fecha,Descripción,Monto\n28/11/2026,ITF,-2.40\n"),
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("carga extracto sin duplicar movimientos en re-cargas, mantiene dos idénticos en la misma fecha y audita", async () => {
    const { servicio, backofficeF1, auditoria } = crearEntornoPrueba();
    const csv = [
      "Fecha,Descripción,Referencia,Monto",
      "28/11/2026,TRANSF LB-AND-100K,OP-1,100000.00",
      "25/11/2026,ITF,,-0.05",
      "25/11/2026,ITF,,-0.05",
      "22/11/2026,ABONO METROPOLI SAC,OP-2,41800.00",
      "27/11/2026,PAGO ABONO TORRES,OP-3,-1850.00",
      "28/11/2026,ABONO ANA TORRES,OP-4,25000.00",
    ].join("\n");

    const primera = await servicio.cargarExtractoCuenta(backofficeF1, {
      cuentaId: "c1",
      nombreArchivo: "interbank-nov.csv",
      buffer: Buffer.from(csv, "utf8"),
    });
    expect(primera).toMatchObject({
      totalLeidos: 6,
      insertados: 6,
      duplicadosOmitidos: 0,
      archivoYaCargado: false,
    });

    const segunda = await servicio.cargarExtractoCuenta(backofficeF1, {
      cuentaId: "c1",
      nombreArchivo: "interbank-nov.csv",
      buffer: Buffer.from(csv, "utf8"),
    });
    expect(segunda).toMatchObject({
      totalLeidos: 6,
      insertados: 0,
      duplicadosOmitidos: 6,
      archivoYaCargado: true,
    });

    const panel = await servicio.listarPanelConciliacion(backofficeF1, { fondoId: "f1" });
    expect(panel.fondos.find((f) => f.id === "f1")?.pendientes).toBe(6);
    expect(panel.cuentas.find((c) => c.id === "c1")?.pendientes).toBe(6);
    expect(panel.resumen.resueltos).toBe(0);
    expect(panel.resumen.totalMovimientos).toBe(6);
    expect(auditoria.filter((a) => a.action === "EXTRACTO_BANCARIO_CARGADO")).toHaveLength(2);
  });

  it("confirma SOLICITUD_SUSCRIPCION reutilizando suscripcion, CUOTA_PROYECTO -> PAGADA, ABONO sin cambiar estado, y GASTO_BANCARIO", async () => {
    const { servicio, backofficeF1, solicitudes, cuotas, abonos, movimientos, auditoria } =
      crearEntornoPrueba();

    const csv = [
      "Fecha,Descripción,Referencia,Monto",
      "28/11/2026,TRANSF LB-AND-100K,OP-1,100000.00",
      "22/11/2026,ABONO METROPOLI SAC,OP-2,41800.00",
      "27/11/2026,PAGO ABONO TORRES,OP-3,-1850.00",
      "25/11/2026,ITF,,-2.40",
      "28/11/2026,ABONO ANA TORRES,OP-4,25000.00",
    ].join("\n");

    await servicio.cargarExtractoCuenta(backofficeF1, {
      cuentaId: "c1",
      nombreArchivo: "nov.csv",
      buffer: Buffer.from(csv, "utf8"),
    });

    const movSol = movimientos.find((m) => m.monto.eq(dec("100000.00")))!;
    const movCuota = movimientos.find((m) => m.monto.eq(dec("41800.00")))!;
    const movAbono = movimientos.find((m) => m.monto.eq(dec("-1850.00")))!;
    const movItf = movimientos.find((m) => m.monto.eq(dec("-2.40")))!;
    const movAporte = movimientos.find((m) => m.monto.eq(dec("25000.00")))!;

    // 1. Solicitud de suscripción -> emite Suscripcion + Aporte y vincula movimiento.aporteId
    const resSol = await servicio.confirmarOCorregirConciliacion(backofficeF1, {
      movimientoId: movSol.id,
      tipoVinculo: "SOLICITUD_SUSCRIPCION",
      entidadId: "sol-1",
    });
    expect(resSol.aporteId).toBe("apo-emit-sol-1");
    expect(solicitudes[0]?.estado).toBe("CONFIRMADA");
    expect(auditoria.some((a) => a.action === "SUSCRIPCION_APORTE_CONFIRMADO")).toBe(true);

    // Idempotencia: no se puede volver a conciliar el mismo movimiento
    await expect(
      servicio.confirmarOCorregirConciliacion(backofficeF1, {
        movimientoId: movSol.id,
        tipoVinculo: "APORTE",
        entidadId: "apo-1",
      }),
    ).rejects.toMatchObject({ status: 409, codigo: "MOVIMIENTO_YA_CONCILIADO" });

    // 2. Cuota proyecto -> marca PAGADA
    await servicio.confirmarOCorregirConciliacion(backofficeF1, {
      movimientoId: movCuota.id,
      tipoVinculo: "CUOTA_PROYECTO",
      entidadId: "cuo-1",
    });
    expect(cuotas[0]?.estado).toBe("PAGADA");
    expect(cuotas[0]?.montoPagado?.toFixed(2)).toBe("41800.00");

    // 3. Abono -> vincula SIN cambiar Abono.estado (regla del coordinador)
    await servicio.confirmarOCorregirConciliacion(backofficeF1, {
      movimientoId: movAbono.id,
      tipoVinculo: "ABONO",
      entidadId: "abn-1",
      esCorreccionManual: true,
      nota: "Pago verificado en extracto Interbank",
    });
    expect(movAbono.abonoId).toBe("abn-1");
    expect(abonos[0]?.estado).toBe("PROGRAMADO");
    expect(auditoria.some((a) => a.action === "MOVIMIENTO_CORREGIDO")).toBe(true);

    // 4. Monto distinto rechazado (nunca ajusta montos)
    await expect(
      servicio.confirmarOCorregirConciliacion(backofficeF1, {
        movimientoId: movAporte.id,
        tipoVinculo: "APORTE",
        entidadId: "apo-emit-sol-1",
      }),
    ).rejects.toMatchObject({ status: 409 });

    // 5. Gasto bancario (rechaza positivo, acepta negativo)
    await expect(
      servicio.marcarGastoBancario(backofficeF1, {
        movimientoId: movAporte.id,
        categoriaGasto: "ITF",
      }),
    ).rejects.toMatchObject({ status: 400, codigo: "SIGNO_INCOMPATIBLE" });

    await servicio.marcarGastoBancario(backofficeF1, {
      movimientoId: movItf.id,
      categoriaGasto: "ITF",
    });
    expect(movItf.estadoConciliacion).toBe("GASTO_BANCARIO");
    expect(auditoria.some((a) => a.action === "MOVIMIENTO_GASTO_BANCARIO")).toBe(true);

    // 6. Aporte normal
    await servicio.confirmarOCorregirConciliacion(backofficeF1, {
      movimientoId: movAporte.id,
      tipoVinculo: "APORTE",
      entidadId: "apo-1",
    });
    expect(movAporte.aporteId).toBe("apo-1");

    const panelFinal = await servicio.listarPanelConciliacion(backofficeF1, { fondoId: "f1" });
    expect(panelFinal.resumen.pendientes).toBe(0);
    expect(panelFinal.resumen.resueltos).toBe(5);
    expect(panelFinal.resumen.conciliados).toBe(4);
    expect(panelFinal.resumen.gastosBancarios).toBe(1);
  });
});
