import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { AlmacenamientoArchivos } from "../../src/integrations/almacenamiento";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorSupervision,
  calcularDiasAtrasoCuota,
  calcularLtv,
  calcularResumenFondo,
  evaluarAlertasProyecto,
  formatearFechaUiSupervision,
  formatearMonedaSupervision,
  formatearPorcentajeSupervision,
  planificarSincronizacionAlertas,
  saldoCapitalProyecto,
  tasacionVigenteTotal,
  validarComentarioSupervision,
  validarRevisionReporte,
  validarUmbralesLtv,
} from "../../src/lib/supervision";
import { crearServicioSupervision } from "../../src/server/supervision/servicio";
import type {
  AlertaSupervisionRegistro,
  BitacoraSupervisionRegistro,
  ComentarioSupervisionRegistro,
  ConfiguracionSupervisionRegistro,
  CuotaProyectoRegistro,
  DatosCajaFondoRegistro,
  DocumentoSupervisionRegistro,
  FondoSupervisionRegistro,
  GarantiaRegistro,
  OperacionSupervisionRegistro,
  RegistroAuditoriaSupervision,
  ReporteOriginadorRegistro,
  RepositorioSupervision,
} from "../../src/server/supervision/types";

function crearAlmacenamientoMemoria(): AlmacenamientoArchivos & {
  archivos: Map<string, { contenido: Buffer; contentType: string }>;
} {
  const archivos = new Map<string, { contenido: Buffer; contentType: string }>();
  return {
    archivos,
    async guardar(clave, contenido, contentType) {
      const buffer = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido);
      archivos.set(clave, { contenido: buffer, contentType });
      return { clave, contentType, tamanoBytes: buffer.byteLength };
    },
    async leer(clave) {
      const item = archivos.get(clave);
      if (!item) throw new Error(`No encontrado: ${clave}`);
      return item.contenido;
    },
    async existe(clave) {
      return archivos.has(clave);
    },
  };
}

function crearRepositorioMemoria(hoy: Date) {
  let seq = 1;
  const fondos = new Map<string, FondoSupervisionRegistro>([
    [
      "fnd-1",
      {
        id: "fnd-1",
        codigo: "FND-01",
        nombre: "Fondo Andino I",
        moneda: "PEN",
        tipoRenta: "FIJA",
        estado: "ACTIVO",
        tasaObjetivo: "14.50",
        configuracionSupervision: null,
      },
    ],
    [
      "fnd-2",
      {
        id: "fnd-2",
        codigo: "FND-02",
        nombre: "Fondo Pacífico II",
        moneda: "USD",
        tipoRenta: "VARIABLE",
        estado: "ACTIVO",
        tasaObjetivo: "16.20",
        configuracionSupervision: null,
      },
    ],
  ]);

  const operaciones = new Map<string, OperacionSupervisionRegistro>([
    [
      "op-1",
      {
        id: "op-1",
        fondoId: "fnd-1",
        fondoNombre: "Fondo Andino I",
        fondoCodigo: "FND-01",
        fondoMoneda: "PEN",
        nombre: "Mutuo M7",
        tipo: "PRESTAMO",
        monto: "1000000.00",
        moneda: "PEN",
        estado: "VIGENTE",
        etapa: "DESEMBOLSADO",
        originadorNombre: "Metrópoli SAC",
        responsableNombre: "Valeria Quispe",
        desembolsoFecha: new Date("2026-08-01T00:00:00.000Z"),
        desembolsoMonto: "1000000.00",
        createdAt: new Date("2026-07-15T00:00:00.000Z"),
        cuotasProyecto: [],
        garantias: [],
        reportesOriginador: [],
        comentariosSupervision: [],
        alertasSupervision: [],
      },
    ],
    [
      "op-2",
      {
        id: "op-2",
        fondoId: "fnd-2",
        fondoNombre: "Fondo Pacífico II",
        fondoCodigo: "FND-02",
        fondoMoneda: "USD",
        nombre: "Proyecto Mirador",
        tipo: "TITULIZACION_VARIABLE_CASCADA",
        monto: "1800000.00",
        moneda: "USD",
        estado: "VIGENTE",
        etapa: "DESEMBOLSADO",
        originadorNombre: "Vidarq SAC",
        responsableNombre: "Valeria Quispe",
        desembolsoFecha: new Date("2026-09-01T00:00:00.000Z"),
        desembolsoMonto: "1800000.00",
        createdAt: new Date("2026-08-20T00:00:00.000Z"),
        cuotasProyecto: [],
        garantias: [],
        reportesOriginador: [],
        comentariosSupervision: [],
        alertasSupervision: [],
      },
    ],
  ]);

  const documentos = new Map<string, DocumentoSupervisionRegistro>();
  const auditorias: Array<RegistroAuditoriaSupervision & { id: string; createdAt: Date }> = [];

  const cajaPorFondo: Record<string, DatosCajaFondoRegistro> = {
    "fnd-1": {
      compromisosTotal: "1500000.00",
      cantidadParticipes: 4,
      movimientosBancarios: [
        { monto: "1500000.00", moneda: "PEN" },
        { monto: "-25000.00", moneda: "PEN" },
      ],
      aportes: [{ monto: "1500000.00", moneda: "PEN" }],
      desembolsos: [{ monto: "1000000.00", moneda: "PEN" }],
      abonosPagados: [{ monto: "25000.00", moneda: "PEN" }],
      abonosProgramados: [
        {
          fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
          monto: "10000.00",
          moneda: "PEN",
        },
        {
          fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
          monto: "15000.00",
          moneda: "PEN",
        },
      ],
      flujosMensuales: [],
    },
    "fnd-2": {
      compromisosTotal: "2000000.00",
      cantidadParticipes: 6,
      movimientosBancarios: [],
      aportes: [],
      desembolsos: [],
      abonosPagados: [],
      abonosProgramados: [],
      flujosMensuales: [],
    },
  };

  function logAuditoria(aud: RegistroAuditoriaSupervision, fallbackId?: string | null) {
    auditorias.push({
      ...aud,
      id: `aud-${seq++}`,
      entityId: aud.entityId ?? fallbackId ?? null,
      createdAt: hoy,
    });
  }

  const repo: RepositorioSupervision = {
    async listarFondos(permitidos) {
      const lista = Array.from(fondos.values());
      if (!permitidos) return lista;
      return lista.filter((f) => permitidos.includes(f.id));
    },
    async obtenerFondoPorId(id) {
      return fondos.get(id) ?? null;
    },
    async obtenerDatosCajaFondo(fondoId) {
      return cajaPorFondo[fondoId] ?? cajaPorFondo["fnd-2"]!;
    },
    async listarOperacionesSupervisadas(fondoIds) {
      const lista = Array.from(operaciones.values());
      if (!fondoIds) return lista;
      return lista.filter((o) => fondoIds.includes(o.fondoId));
    },
    async obtenerOperacionPorId(id) {
      return operaciones.get(id) ?? null;
    },
    async obtenerCuotaPorId(cuotaId) {
      for (const op of operaciones.values()) {
        const cuota = op.cuotasProyecto.find((c) => c.id === cuotaId);
        if (cuota) return { ...cuota, fondoId: op.fondoId };
      }
      return null;
    },
    async obtenerGarantiaPorId(garantiaId) {
      for (const op of operaciones.values()) {
        const g = op.garantias.find((item) => item.id === garantiaId);
        if (g) return { ...g, fondoId: op.fondoId };
      }
      return null;
    },
    async obtenerReportePorId(reporteId) {
      for (const op of operaciones.values()) {
        const r = op.reportesOriginador.find((item) => item.id === reporteId);
        if (r) return { ...r, fondoId: op.fondoId };
      }
      return null;
    },
    async obtenerDocumentoPorId(docId) {
      return documentos.get(docId) ?? null;
    },
    async obtenerAlertaPorId(alertaId) {
      for (const op of operaciones.values()) {
        const a = op.alertasSupervision.find((item) => item.id === alertaId);
        if (a) return a;
      }
      return null;
    },
    async obtenerBitacoraProyecto(operacionId): Promise<BitacoraSupervisionRegistro[]> {
      return auditorias
        .filter(
          (a) =>
            (a.entityType === "operacion" && a.entityId === operacionId) ||
            a.metadata?.operacionId === operacionId,
        )
        .map((a) => ({
          id: a.id,
          action: a.action,
          actorEmail: a.actorEmail,
          entityType: a.entityType,
          entityId: a.entityId,
          metadata: a.metadata ?? null,
          createdAt: a.createdAt,
        }));
    },
    async guardarConfiguracionLtv(data, auditoria): Promise<ConfiguracionSupervisionRegistro> {
      const fondo = fondos.get(data.fondoId)!;
      const cfg: ConfiguracionSupervisionRegistro = {
        fondoId: data.fondoId,
        ltvAlertaPct: data.ltvAlertaPct,
        ltvTopePct: data.ltvTopePct,
        actualizadoPorCorreo: data.actualizadoPorCorreo,
        updatedAt: hoy,
      };
      fondo.configuracionSupervision = cfg;
      logAuditoria(auditoria, fondo.id);
      return cfg;
    },
    async crearCuota(data, auditoria): Promise<CuotaProyectoRegistro> {
      const op = operaciones.get(data.operacionId)!;
      const cuota: CuotaProyectoRegistro = {
        id: `cuo-${seq++}`,
        operacionId: data.operacionId,
        numero: data.numero,
        fechaVencimiento: data.fechaVencimiento,
        capital: data.capital,
        interes: data.interes,
        moneda: data.moneda,
        montoPagado: null,
        pagadoEn: null,
        referenciaPago: null,
        estado: data.estado,
        registradoPorCorreo: data.registradoPorCorreo,
        createdAt: hoy,
        updatedAt: hoy,
      };
      op.cuotasProyecto.push(cuota);
      logAuditoria(auditoria, cuota.id);
      return cuota;
    },
    async registrarPagoCuota(cuotaId, data, auditoria): Promise<CuotaProyectoRegistro> {
      for (const op of operaciones.values()) {
        const cuota = op.cuotasProyecto.find((c) => c.id === cuotaId);
        if (cuota) {
          cuota.pagadoEn = data.pagadoEn;
          cuota.montoPagado = data.montoPagado;
          cuota.referenciaPago = data.referenciaPago;
          cuota.estado = "PAGADA";
          cuota.registradoPorCorreo = data.registradoPorCorreo;
          cuota.updatedAt = hoy;
          logAuditoria(auditoria, cuota.id);
          return cuota;
        }
      }
      throw new Error("Cuota no encontrada");
    },
    async crearGarantia(data, auditoria): Promise<GarantiaRegistro> {
      const op = operaciones.get(data.operacionId)!;
      const g: GarantiaRegistro = {
        id: `gar-${seq++}`,
        ...data,
        createdAt: hoy,
        updatedAt: hoy,
      };
      op.garantias.push(g);
      logAuditoria(auditoria, g.id);
      return g;
    },
    async actualizarGarantia(garantiaId, data, auditoria): Promise<GarantiaRegistro> {
      for (const op of operaciones.values()) {
        const idx = op.garantias.findIndex((g) => g.id === garantiaId);
        if (idx >= 0) {
          const prev = op.garantias[idx]!;
          const updated: GarantiaRegistro = {
            ...prev,
            ...data,
            updatedAt: hoy,
          };
          op.garantias[idx] = updated;
          logAuditoria(auditoria, garantiaId);
          return updated;
        }
      }
      throw new Error("Garantía no encontrada");
    },
    async crearReporteOriginador(data, auditoria): Promise<ReporteOriginadorRegistro> {
      const op = operaciones.get(data.operacionId)!;
      let doc: DocumentoSupervisionRegistro | null = null;
      if (data.documento) {
        doc = {
          id: `doc-${seq++}`,
          fondoId: data.documento.fondoId,
          codigoDocumento: data.documento.codigoDocumento,
          nombre: data.documento.nombre,
          nombreArchivo: data.documento.nombreArchivo,
          mimeType: data.documento.mimeType,
          tamanoBytes: data.documento.tamanoBytes,
          version: 1,
          ruta: data.documento.ruta,
          hashSha256: data.documento.hashSha256,
          visibleParaInversionistas: false,
          subidoPorCorreo: data.documento.subidoPorCorreo,
          createdAt: hoy,
        };
        documentos.set(doc.id, doc);
      }
      const rep: ReporteOriginadorRegistro = {
        id: `rep-${seq++}`,
        operacionId: data.operacionId,
        periodo: data.periodo,
        nombre: data.nombre,
        subidoPorNombre: data.subidoPorNombre,
        subidoPorId: data.subidoPorId,
        documentoId: doc?.id ?? null,
        estadoRevision: data.estadoRevision,
        observacionRevision: null,
        revisadoPorId: null,
        revisadoPorCorreo: null,
        revisadoEn: null,
        createdAt: hoy,
        updatedAt: hoy,
        documento: doc,
      };
      op.reportesOriginador.push(rep);
      logAuditoria(
        { ...auditoria, metadata: { ...(auditoria.metadata ?? {}), documentoId: doc?.id ?? null } },
        rep.id,
      );
      return rep;
    },
    async revisarReporteOriginador(reporteId, data, auditoria) {
      for (const op of operaciones.values()) {
        const rep = op.reportesOriginador.find((r) => r.id === reporteId);
        if (rep) {
          rep.estadoRevision = data.estadoRevision;
          rep.observacionRevision = data.observacionRevision;
          rep.revisadoPorId = data.revisadoPorId;
          rep.revisadoPorCorreo = data.revisadoPorCorreo;
          rep.revisadoEn = data.revisadoEn;
          rep.updatedAt = hoy;
          logAuditoria(auditoria, rep.id);
          return rep;
        }
      }
      throw new Error("Reporte no encontrado");
    },
    async crearComentarioSupervision(data, listaAuds): Promise<ComentarioSupervisionRegistro> {
      const op = operaciones.get(data.operacionId)!;
      const com: ComentarioSupervisionRegistro = {
        id: `com-${seq++}`,
        ...data,
        createdAt: hoy,
        updatedAt: hoy,
      };
      op.comentariosSupervision.push(com);
      for (const a of listaAuds) {
        logAuditoria(a, com.id);
      }
      return com;
    },
    async aplicarSincronizacionAlertas(fondoId, operacionId, plan, ahora, auditoria) {
      const op = operaciones.get(operacionId)!;
      for (const c of plan.crear) {
        if (!op.alertasSupervision.some((a) => a.claveUnica === c.claveUnica)) {
          op.alertasSupervision.push({
            id: `alr-${seq++}`,
            fondoId,
            operacionId,
            tipo: c.tipo,
            claveUnica: c.claveUnica,
            mensaje: c.mensaje,
            severidad: c.severidad,
            estado: "ACTIVA",
            detectadaEn: ahora,
            resueltaEn: null,
            updatedAt: ahora,
          });
        }
      }
      for (const upd of plan.actualizar) {
        const a = op.alertasSupervision.find((x) => x.id === upd.id);
        if (a) {
          a.mensaje = upd.mensaje;
          a.severidad = upd.severidad;
          a.updatedAt = ahora;
        }
      }
      for (const id of plan.resolverIds) {
        const a = op.alertasSupervision.find((x) => x.id === id);
        if (a && a.estado === "ACTIVA") {
          a.estado = "ATENDIDA";
          a.resueltaEn = ahora;
          a.updatedAt = ahora;
        }
      }
      if (auditoria) {
        logAuditoria(auditoria, operacionId);
      }
      return op.alertasSupervision;
    },
    async marcarAlertaAtendida(data, auditoria): Promise<AlertaSupervisionRegistro> {
      const op = operaciones.get(data.operacionId)!;
      let alerta =
        (data.alertaId ? op.alertasSupervision.find((a) => a.id === data.alertaId) : undefined) ??
        op.alertasSupervision.find((a) => a.claveUnica === data.claveUnica);
      if (!alerta) {
        alerta = {
          id: `alr-${seq++}`,
          fondoId: data.fondoId,
          operacionId: data.operacionId,
          tipo: data.tipo,
          claveUnica: data.claveUnica,
          mensaje: data.mensaje,
          severidad: data.severidad,
          estado: "ATENDIDA",
          detectadaEn: data.resueltaEn,
          resueltaEn: data.resueltaEn,
          updatedAt: data.resueltaEn,
        };
        op.alertasSupervision.push(alerta);
      } else {
        alerta.estado = "ATENDIDA";
        alerta.resueltaEn = data.resueltaEn;
        alerta.updatedAt = data.resueltaEn;
      }
      logAuditoria(auditoria, alerta.id);
      return alerta;
    },
    async registrarAuditoria(auditoria) {
      logAuditoria(auditoria);
    },
  };

  return { repo, auditorias, documentos, operaciones };
}

const ADMIN: UsuarioAcceso = {
  id: "u-admin",
  nombre: "Admin",
  email: "admin@lockbridge.pe",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const INVERSIONES_F1: UsuarioAcceso = {
  id: "u-inv",
  nombre: "Analista Inversiones",
  email: "inversiones@lockbridge.pe",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-1", rol: "INVERSIONES" }],
};

const BACKOFFICE_F1: UsuarioAcceso = {
  id: "u-bo",
  nombre: "Operador Backoffice",
  email: "backoffice@lockbridge.pe",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-1", rol: "BACKOFFICE" }],
};

const COMITE_F1: UsuarioAcceso = {
  id: "u-com",
  nombre: "Miembro Comité",
  email: "comite@lockbridge.pe",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-1", rol: "COMITE" }],
};

const INVERSIONISTA_F1: UsuarioAcceso = {
  id: "u-lp",
  nombre: "Inversionista",
  email: "lp@ejemplo.pe",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fnd-1", rol: "INVERSIONISTA" }],
};

describe("cálculos puros de supervisión (Decimal)", () => {
  it("calcula saldo de capital restando solo capital de cuotas pagadas", () => {
    const saldo = saldoCapitalProyecto("1000000.00", [
      { capital: "120000.55", estado: "PAGADA" },
      { capital: "80000.45", estado: "PAGADA" },
      { capital: "100000.00", estado: "PENDIENTE" },
      { capital: "50000.00", estado: "ATRASADA" },
    ]);
    expect(saldo.toFixed(2)).toBe("799999.00");

    const saldoClamped = saldoCapitalProyecto("100.00", [{ capital: "150.00", estado: "PAGADA" }]);
    expect(saldoClamped.toFixed(2)).toBe("0.00");
  });

  it("prioriza garantías con computaEnLtv y excluye liberadas", () => {
    const res1 = tasacionVigenteTotal([
      {
        estado: "INSCRITA_SUNARP",
        tasacionVigente: "2000000.00",
        fechaTasacion: new Date("2026-10-01T00:00:00.000Z"),
        computaEnLtv: true,
      },
      {
        estado: "VIGENTE",
        tasacionVigente: "500000.00",
        fechaTasacion: new Date("2026-11-01T00:00:00.000Z"),
        computaEnLtv: false,
      },
      {
        estado: "LIBERADA",
        tasacionVigente: "900000.00",
        fechaTasacion: new Date("2026-12-01T00:00:00.000Z"),
        computaEnLtv: true,
      },
    ]);
    expect(res1.total.toFixed(2)).toBe("2000000.00");
    expect(res1.usoMarcadorComputaEnLtv).toBe(true);

    const res2 = tasacionVigenteTotal([
      {
        estado: "VIGENTE",
        tasacionVigente: "300000.00",
        fechaTasacion: new Date("2026-10-01T00:00:00.000Z"),
        computaEnLtv: false,
      },
      {
        estado: "VIGENTE",
        tasacionVigente: "700000.00",
        fechaTasacion: new Date("2026-11-01T00:00:00.000Z"),
        computaEnLtv: false,
      },
    ]);
    expect(res2.total.toFixed(2)).toBe("1000000.00");
    expect(res2.usoMarcadorComputaEnLtv).toBe(false);
  });

  it("calcula LTV con precisión Decimal, null si tasación es 0 y respeta umbrales", () => {
    expect(calcularLtv("1000.00", "0.00")).toMatchObject({
      ltvPct: null,
      estado: "SIN_TASACION",
    });

    const normal = calcularLtv("600000.00", "1000000.00");
    expect(normal.ltvPct?.toFixed(2)).toBe("60.00");
    expect(normal.estado).toBe("NORMAL");

    const alerta = calcularLtv("680000.00", "1000000.00");
    expect(alerta.ltvPct?.toFixed(2)).toBe("68.00");
    expect(alerta.estado).toBe("ALERTA");

    const tope = calcularLtv("750000.00", "1000000.00");
    expect(tope.ltvPct?.toFixed(2)).toBe("75.00");
    expect(tope.estado).toBe("TOPE");

    const custom = calcularLtv("600000.00", "1000000.00", "55.00", "60.00");
    expect(custom.estado).toBe("TOPE");
  });

  it("calcula días de atraso dinámicos para cuotas pagadas y vencidas", () => {
    const vence = new Date("2026-12-03T00:00:00.000Z");
    const hoy = new Date("2026-12-15T00:00:00.000Z");

    expect(calcularDiasAtrasoCuota(vence, "PENDIENTE", null, hoy)).toBe(12);
    expect(calcularDiasAtrasoCuota(vence, "ATRASADA", null, hoy)).toBe(12);
    expect(
      calcularDiasAtrasoCuota(vence, "PAGADA", new Date("2026-12-08T00:00:00.000Z"), hoy),
    ).toBe(5);
    expect(
      calcularDiasAtrasoCuota(vence, "PAGADA", new Date("2026-12-01T00:00:00.000Z"), hoy),
    ).toBe(0);
  });

  it("evalúa las 4 alertas automáticas de forma idempotente", () => {
    const hoy = new Date("2026-12-15T00:00:00.000Z");
    const evaluadas = evaluarAlertasProyecto({
      operacionId: "op-1",
      estadoOperacion: "VIGENTE",
      fechaInicioSupervision: new Date("2026-08-01T00:00:00.000Z"),
      cuotas: [
        {
          numero: 7,
          fechaVencimiento: new Date("2026-11-29T00:00:00.000Z"),
          capital: "50000.00",
          interes: "10000.00",
          estado: "PENDIENTE",
          pagadoEn: null,
        },
      ],
      garantias: [
        {
          id: "gar-1",
          titulo: "Póliza todo riesgo",
          tipo: "POLIZA_SEGURO",
          estado: "VIGENTE",
          tasacionVigente: "1000000.00",
          fechaTasacion: new Date("2026-01-01T00:00:00.000Z"),
          venceTasacionEn: new Date("2026-12-30T00:00:00.000Z"),
          vencePolizaORenuevaEn: new Date("2026-12-25T00:00:00.000Z"),
          computaEnLtv: true,
        },
      ],
      reportes: [
        {
          id: "rep-1",
          periodo: "2026-11",
          nombre: "Constancia de pago",
          estadoRevision: "FALTANTE",
        },
      ],
      ltv: calcularLtv("760000.00", "1000000.00", "65.00", "75.00"),
      hoy,
    });

    const tipos = evaluadas.map((a) => a.tipo);
    expect(tipos).toContain("CUOTA_ATRASADA");
    expect(tipos).toContain("LTV_SOBRE_TOPE");
    expect(tipos).not.toContain("LTV_SOBRE_ALERTA");
    expect(tipos).toContain("VENCIMIENTO_30_DIAS");
    expect(tipos).toContain("REPORTE_FALTANTE");

    const ltvAlert = evaluadas.find((a) => a.tipo === "LTV_SOBRE_TOPE");
    expect(ltvAlert?.severidad).toBe("DANGER");

    // Reconciliación idempotente: no vuelve a crear alertas ya existentes ni pisa ATENDIDA
    const plan1 = planificarSincronizacionAlertas(evaluadas, []);
    expect(plan1.crear.length).toBe(evaluadas.length);

    const existentes = evaluadas.map((e, idx) => ({
      id: `a-${idx}`,
      claveUnica: e.claveUnica,
      estado: e.tipo === "CUOTA_ATRASADA" ? ("ATENDIDA" as const) : ("ACTIVA" as const),
      mensaje: e.mensaje,
      severidad: e.severidad,
    }));
    const plan2 = planificarSincronizacionAlertas(evaluadas, existentes);
    expect(plan2.crear.length).toBe(0);
    expect(plan2.resolverIds.length).toBe(0);

    // Si desaparece el problema, la alerta activa pasa a resolverse
    const plan3 = planificarSincronizacionAlertas([], existentes);
    expect(plan3.resolverIds.length).toBe(evaluadas.length - 1);
  });

  it("calcula el resumen financiero del fondo en su moneda", () => {
    const res = calcularResumenFondo({
      moneda: "PEN",
      tasaObjetivo: "14.50",
      compromisosTotal: "1000000.00",
      proyectosActivosSaldos: ["600000.00", "200000.00"],
      movimientosBancarios: [
        { monto: "1000000.00", moneda: "PEN" },
        { monto: "-50000.00", moneda: "PEN" },
        { monto: "9999.00", moneda: "USD" },
      ],
      aportes: [],
      desembolsos: [{ monto: "800000.00", moneda: "PEN" }],
      abonosPagados: [],
      abonosProgramados: [
        {
          fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
          monto: "10000.00",
          moneda: "PEN",
        },
        {
          fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
          monto: "5500.00",
          moneda: "PEN",
        },
        {
          fechaProgramada: new Date("2027-01-31T00:00:00.000Z"),
          monto: "8000.00",
          moneda: "PEN",
        },
      ],
      flujosMensuales: [],
    });

    expect(res.colocado.toFixed(2)).toBe("800000.00");
    expect(res.porcentajeSobreCompromisos?.toFixed(2)).toBe("80.00");
    expect(res.caja.toFixed(2)).toBe("150000.00");
    expect(res.cajaFuente).toBe("MOVIMIENTOS");
    expect(res.proximoPagoParticipes?.montoTotal.toFixed(2)).toBe("15500.00");
    expect(res.proximoPagoParticipes?.cantidadAbonos).toBe(2);
  });

  it("valida umbrales, revisiones, comentarios y formato de marca", () => {
    expect(validarUmbralesLtv({ ltvAlertaPct: "60", ltvTopePct: "70" }).ltvAlertaPct).toEqual(
      new Prisma.Decimal("60.00"),
    );
    expect(() => validarUmbralesLtv({ ltvAlertaPct: "75", ltvTopePct: "75" })).toThrow(
      ErrorSupervision,
    );
    expect(() => validarUmbralesLtv({ ltvAlertaPct: "0", ltvTopePct: "70" })).toThrow(
      ErrorSupervision,
    );
    expect(() => validarUmbralesLtv({ ltvAlertaPct: "65", ltvTopePct: "105" })).toThrow(
      ErrorSupervision,
    );

    expect(() =>
      validarRevisionReporte({ estadoRevision: "OBSERVADO", observacionRevision: "ok" }),
    ).toThrow(ErrorSupervision);

    const com = validarComentarioSupervision({
      mes: "2026-11",
      texto: "Se registró retraso en cobranza y se inició requerimiento.",
      esHechoRelevantePublicable: true,
    });
    expect(com.esHechoRelevantePublicable).toBe(true);
    expect(com.tituloHechoRelevante).toBeNull();

    expect(formatearMonedaSupervision("1250000.5", "PEN")).toBe("S/ 1,250,000.50");
    expect(formatearPorcentajeSupervision("68.00")).toBe("68 %");
    expect(formatearFechaUiSupervision("2026-12-15T00:00:00.000Z")).toBe("15 dic 2026");
  });
});

describe("servicio de supervisión: permisos, reportes y AuditLog", () => {
  it("aplica matriz estricta de permisos (incluyendo BACKOFFICE no asignado)", async () => {
    const hoy = new Date("2026-12-15T00:00:00.000Z");
    const { repo } = crearRepositorioMemoria(hoy);
    const almacenamiento = crearAlmacenamientoMemoria();
    const servicio = crearServicioSupervision({
      repositorio: repo,
      almacenamiento,
      ahora: () => hoy,
    });

    // INVERSIONISTA bloqueado (403)
    await expect(servicio.obtenerPanelSupervision(INVERSIONISTA_F1)).rejects.toMatchObject({
      statusHttp: 403,
    });

    // Usuario interno con 2FA pendiente bloqueado (403)
    const prev2fa = process.env.SEGUNDO_FACTOR_OBLIGATORIO;
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = "true";
    try {
      await expect(
        servicio.obtenerPanelSupervision({ ...INVERSIONES_F1, twoFactorEnabled: false }),
      ).rejects.toMatchObject({ statusHttp: 403 });
    } finally {
      if (prev2fa === undefined) delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
      else process.env.SEGUNDO_FACTOR_OBLIGATORIO = prev2fa;
    }

    // BACKOFFICE no asignado a fnd-2 recibe 403 al leer y al mutar
    await expect(
      servicio.obtenerPanelSupervision(BACKOFFICE_F1, { fondoId: "fnd-2" }),
    ).rejects.toMatchObject({ statusHttp: 403 });
    await expect(
      servicio.obtenerVistaProyectoSupervision(BACKOFFICE_F1, "op-2"),
    ).rejects.toMatchObject({ statusHttp: 403 });
    await expect(
      servicio.actualizarUmbralesLtv(BACKOFFICE_F1, "fnd-2", {
        ltvAlertaPct: "60",
        ltvTopePct: "70",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });
    await expect(
      servicio.crearComentarioSupervision(BACKOFFICE_F1, "op-2", {
        mes: "2026-11",
        texto: "Intento en fondo ajeno",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // INVERSIONES asignado opera en fnd-1 pero NO puede editar umbrales LTV (403)
    await expect(
      servicio.actualizarUmbralesLtv(INVERSIONES_F1, "fnd-1", {
        ltvAlertaPct: "60",
        ltvTopePct: "70",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // COMITE asignado puede leer fnd-1 pero NO mutar (403)
    const panelComite = await servicio.obtenerPanelSupervision(COMITE_F1, { fondoId: "fnd-1" });
    expect(panelComite.fondos.map((f) => f.id)).toEqual(["fnd-1"]);
    expect(panelComite.puedeOperarFondoActivo).toBe(false);
    await expect(
      servicio.crearCuotaProyecto(COMITE_F1, "op-1", {
        numero: 1,
        fechaVencimiento: "2026-12-30",
        capital: "50000",
        interes: "10000",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // BACKOFFICE asignado SÍ edita umbrales LTV en fnd-1
    const cfg = await servicio.actualizarUmbralesLtv(BACKOFFICE_F1, "fnd-1", {
      ltvAlertaPct: "60.00",
      ltvTopePct: "72.00",
    });
    expect(cfg.ltvAlertaPct).toBe("60.00");
    expect(cfg.ltvTopePct).toBe("72.00");

    // ADMIN accede a ambos fondos
    const panelAdmin = await servicio.obtenerPanelSupervision(ADMIN);
    expect(panelAdmin.fondos.length).toBe(2);
  });

  it("ejecuta flujo completo de cuotas, garantías/LTV, reportes internos, hecho relevante y AuditLog", async () => {
    // 15:00 UTC equivale a 10:00 en America/Lima (UTC-5) del mismo día 15 dic 2026.
    const hoy = new Date("2026-12-15T15:00:00.000Z");
    const { repo, auditorias, documentos } = crearRepositorioMemoria(hoy);
    const almacenamiento = crearAlmacenamientoMemoria();
    const servicio = crearServicioSupervision({
      repositorio: repo,
      almacenamiento,
      ahora: () => hoy,
    });

    // 1. Agregar cuota atrasada y garantía con tasación que genera LTV > 65 %
    let vista = await servicio.crearCuotaProyecto(INVERSIONES_F1, "op-1", {
      numero: 1,
      fechaVencimiento: "2026-12-03",
      capital: "100000.00",
      interes: "15000.00",
    });
    expect(vista.cuotas[0]?.estadoEfectivo).toBe("ATRASADA");
    expect(vista.cuotas[0]?.diasAtraso).toBe(12);

    vista = await servicio.crearGarantia(INVERSIONES_F1, "op-1", {
      tipo: "HIPOTECA",
      titulo: "Hipoteca 1er rango",
      detalle: "Inmueble Lima Sur",
      tasacionVigente: "1450000.00",
      fechaTasacion: "2026-10-01",
      vencePolizaORenuevaEn: "2026-12-30",
      estado: "INSCRITA_SUNARP",
      computaEnLtv: true,
    });
    // 1,000,000 / 1,450,000 = 68.97 % -> ALERTA
    expect(vista.proyecto.ltvPct).toBe("68.97");
    expect(vista.proyecto.ltvEstado).toBe("ALERTA");
    expect(vista.alertas.some((a) => a.tipo === "CUOTA_ATRASADA")).toBe(true);
    expect(vista.alertas.some((a) => a.tipo === "LTV_SOBRE_ALERTA")).toBe(true);
    expect(vista.alertas.some((a) => a.tipo === "VENCIMIENTO_30_DIAS")).toBe(true);

    // 2. Registrar pago recibido -> reduce saldo y LTV baja bajo 65 %
    const cuotaId = vista.cuotas[0]!.id;
    vista = await servicio.registrarPagoCuota(BACKOFFICE_F1, cuotaId, {
      pagadoEn: "2026-12-15",
      montoPagado: "115000.00",
      referenciaPago: "OP-778899",
    });
    expect(vista.proyecto.saldoCapital).toBe("900000.00");
    // 900,000 / 1,450,000 = 62.07 % -> NORMAL
    expect(vista.proyecto.ltvPct).toBe("62.07");
    expect(vista.proyecto.ltvEstado).toBe("NORMAL");

    // 3. Reporte con archivo inválido rechazado; PDF válido se guarda con visibleParaInversionistas: false
    await expect(
      servicio.subirReporteOriginador(INVERSIONES_F1, "op-1", {
        periodo: "2026-11",
        nombre: "Archivo ejecutable",
        archivo: {
          nombreArchivo: "malicioso.exe",
          mimeType: "application/octet-stream",
          contenido: Buffer.from("MZ"),
        },
      }),
    ).rejects.toMatchObject({ statusHttp: 415 });

    vista = await servicio.subirReporteOriginador(INVERSIONES_F1, "op-1", {
      periodo: "2026-11",
      nombre: "Estados financieros noviembre",
      archivo: {
        nombreArchivo: "eeff-nov.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4 contenido prueba"),
      },
    });
    const rep = vista.reportes[0]!;
    expect(rep.documentoVisibleInversionistas).toBe(false);
    expect(documentos.get(rep.documentoId!)?.visibleParaInversionistas).toBe(false);

    // Descarga permitida a COMITE asignado, bloqueada a INVERSIONISTA y BACKOFFICE no asignado
    const descarga = await servicio.descargarDocumentoReporte(COMITE_F1, rep.documentoId!);
    expect(descarga.bytes.toString()).toContain("%PDF-1.4");
    await expect(
      servicio.descargarDocumentoReporte(INVERSIONISTA_F1, rep.documentoId!),
    ).rejects.toMatchObject({ statusHttp: 403 });
    await expect(
      servicio.descargarDocumentoReporte(BACKOFFICE_F1, "doc-inexistente"),
    ).rejects.toMatchObject({ statusHttp: 404 });

    // 4. Comentario mensual con hecho relevante publicable
    vista = await servicio.crearComentarioSupervision(INVERSIONES_F1, "op-1", {
      mes: "2026-11",
      texto: "Se acordó plan de regularización con la gerencia del originador.",
      esHechoRelevantePublicable: true,
      tituloHechoRelevante: "Plan de regularización aprobado",
    });
    expect(vista.comentarios[0]?.esHechoRelevantePublicable).toBe(true);

    // 5. Marcar alerta como atendida
    const alertaVence = vista.alertas.find((a) => a.tipo === "VENCIMIENTO_30_DIAS")!;
    const atendida = await servicio.marcarAlertaAtendida(INVERSIONES_F1, {
      alertaId: alertaVence.id,
      operacionId: "op-1",
      claveUnica: alertaVence.claveUnica,
    });
    expect(atendida.estado).toBe("ATENDIDA");

    // 6. Auditoría completa
    const acciones = new Set(auditorias.map((a) => a.action));
    expect(acciones.has("SUPERVISION_CUOTA_CREADA")).toBe(true);
    expect(acciones.has("SUPERVISION_GARANTIA_CREADA")).toBe(true);
    expect(acciones.has("SUPERVISION_PAGO_CUOTA_REGISTRADO")).toBe(true);
    expect(acciones.has("SUPERVISION_REPORTE_SUBIDO")).toBe(true);
    expect(acciones.has("SUPERVISION_REPORTE_DESCARGADO")).toBe(true);
    expect(acciones.has("SUPERVISION_COMENTARIO_CREADO")).toBe(true);
    expect(acciones.has("SUPERVISION_HECHO_RELEVANTE_MARCADO")).toBe(true);
    expect(acciones.has("SUPERVISION_ALERTA_ATENDIDA")).toBe(true);
    expect(acciones.has("SUPERVISION_ALERTAS_SINCRONIZADAS")).toBe(true);
  });
});
