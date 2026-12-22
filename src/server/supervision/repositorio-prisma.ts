import { Prisma } from "@prisma/client";
import type {
  AlertaEvaluada,
  MonedaSupervision,
  SeveridadAlertaCodigo,
} from "../../lib/supervision";
import { prisma } from "../auth/prisma";
import type {
  AlertaSupervisionRegistro,
  BitacoraSupervisionRegistro,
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
} from "./types";

function convertirMetadataJson(
  metadata: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!metadata) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

async function escribirAuditoriaTx(
  tx: Prisma.TransactionClient,
  auditoria: RegistroAuditoriaSupervision,
  entityIdFallback?: string | null,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: auditoria.actorId,
      actorEmail: auditoria.actorEmail,
      action: auditoria.action,
      entityType: auditoria.entityType,
      entityId: auditoria.entityId ?? entityIdFallback ?? null,
      metadata: convertirMetadataJson(auditoria.metadata),
      ipAddress: auditoria.ipAddress ?? null,
    },
  });
}

const INCLUDE_FONDO = {
  configuracionSupervision: true,
} satisfies Prisma.FondoInclude;

const INCLUDE_OPERACION = {
  fondo: {
    select: {
      id: true,
      nombre: true,
      codigo: true,
      moneda: true,
    },
  },
  originador: {
    select: { razonSocial: true },
  },
  responsable: {
    select: { name: true },
  },
  desembolso: {
    select: { fecha: true, monto: true },
  },
  cuotasProyecto: {
    orderBy: { numero: "asc" as const },
  },
  garantias: {
    orderBy: [{ createdAt: "asc" as const }],
  },
  reportesOriginador: {
    include: { documento: true },
    orderBy: [{ periodo: "desc" as const }, { createdAt: "desc" as const }],
  },
  comentariosSupervision: {
    orderBy: [{ mes: "desc" as const }, { createdAt: "desc" as const }],
  },
  alertasSupervision: {
    orderBy: [{ detectadaEn: "desc" as const }],
  },
} satisfies Prisma.OperacionInclude;

type FondoPayload = Prisma.FondoGetPayload<{ include: typeof INCLUDE_FONDO }>;
type OperacionPayload = Prisma.OperacionGetPayload<{ include: typeof INCLUDE_OPERACION }>;
type ReportePayload = Prisma.ReporteOriginadorGetPayload<{ include: { documento: true } }>;

function mapearConfiguracion(
  cfg: FondoPayload["configuracionSupervision"],
): ConfiguracionSupervisionRegistro | null {
  if (!cfg) return null;
  return {
    fondoId: cfg.fondoId,
    ltvAlertaPct: cfg.ltvAlertaPct.toString(),
    ltvTopePct: cfg.ltvTopePct.toString(),
    actualizadoPorCorreo: cfg.actualizadoPorCorreo,
    updatedAt: cfg.updatedAt,
  };
}

function mapearFondo(fondo: FondoPayload): FondoSupervisionRegistro {
  return {
    id: fondo.id,
    codigo: fondo.codigo,
    nombre: fondo.nombre,
    moneda: fondo.moneda as MonedaSupervision,
    tipoRenta: fondo.tipoRenta,
    estado: fondo.estado,
    tasaObjetivo: fondo.tasaObjetivo.toString(),
    configuracionSupervision: mapearConfiguracion(fondo.configuracionSupervision),
  };
}

function mapearDocumento(
  doc: NonNullable<ReportePayload["documento"]>,
): DocumentoSupervisionRegistro {
  return {
    id: doc.id,
    fondoId: doc.fondoId,
    codigoDocumento: doc.codigoDocumento,
    nombre: doc.nombre,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    version: doc.version,
    ruta: doc.ruta,
    hashSha256: doc.hashSha256,
    visibleParaInversionistas: doc.visibleParaInversionistas,
    subidoPorCorreo: doc.subidoPorCorreo,
    createdAt: doc.createdAt,
  };
}

function mapearCuota(cuota: OperacionPayload["cuotasProyecto"][number]): CuotaProyectoRegistro {
  return {
    id: cuota.id,
    operacionId: cuota.operacionId,
    numero: cuota.numero,
    fechaVencimiento: cuota.fechaVencimiento,
    capital: cuota.capital.toString(),
    interes: cuota.interes.toString(),
    moneda: cuota.moneda as MonedaSupervision,
    montoPagado: cuota.montoPagado !== null ? cuota.montoPagado.toString() : null,
    pagadoEn: cuota.pagadoEn,
    referenciaPago: cuota.referenciaPago,
    estado: cuota.estado,
    registradoPorCorreo: cuota.registradoPorCorreo,
    createdAt: cuota.createdAt,
    updatedAt: cuota.updatedAt,
  };
}

function mapearGarantia(g: OperacionPayload["garantias"][number]): GarantiaRegistro {
  return {
    id: g.id,
    operacionId: g.operacionId,
    tipo: g.tipo,
    titulo: g.titulo,
    detalle: g.detalle,
    moneda: (g.moneda as MonedaSupervision | null) ?? null,
    valorDeclarado: g.valorDeclarado !== null ? g.valorDeclarado.toString() : null,
    tasacionVigente: g.tasacionVigente !== null ? g.tasacionVigente.toString() : null,
    fechaTasacion: g.fechaTasacion,
    venceTasacionEn: g.venceTasacionEn,
    vencePolizaORenuevaEn: g.vencePolizaORenuevaEn,
    estado: g.estado,
    computaEnLtv: g.computaEnLtv,
    actualizadoPorCorreo: g.actualizadoPorCorreo,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };
}

function mapearReporte(r: ReportePayload): ReporteOriginadorRegistro {
  return {
    id: r.id,
    operacionId: r.operacionId,
    periodo: r.periodo,
    nombre: r.nombre,
    subidoPorNombre: r.subidoPorNombre,
    subidoPorId: r.subidoPorId,
    documentoId: r.documentoId,
    estadoRevision: r.estadoRevision,
    observacionRevision: r.observacionRevision,
    revisadoPorId: r.revisadoPorId,
    revisadoPorCorreo: r.revisadoPorCorreo,
    revisadoEn: r.revisadoEn,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    documento: r.documento ? mapearDocumento(r.documento) : null,
  };
}

function mapearAlerta(
  a: OperacionPayload["alertasSupervision"][number],
): AlertaSupervisionRegistro {
  return {
    id: a.id,
    fondoId: a.fondoId,
    operacionId: a.operacionId,
    tipo: a.tipo,
    claveUnica: a.claveUnica,
    mensaje: a.mensaje,
    severidad: a.severidad,
    estado: a.estado,
    detectadaEn: a.detectadaEn,
    resueltaEn: a.resueltaEn,
    updatedAt: a.updatedAt,
  };
}

function mapearOperacion(op: OperacionPayload): OperacionSupervisionRegistro | null {
  if (!op.fondo) {
    return null;
  }
  return {
    id: op.id,
    fondoId: op.fondo.id,
    fondoNombre: op.fondo.nombre,
    fondoCodigo: op.fondo.codigo,
    fondoMoneda: op.fondo.moneda as MonedaSupervision,
    nombre: op.nombre,
    tipo: op.tipo,
    monto: op.monto.toString(),
    moneda: op.moneda as MonedaSupervision,
    estado: op.estado,
    etapa: op.etapa,
    originadorNombre: op.originador?.razonSocial ?? null,
    responsableNombre: op.responsable?.name ?? null,
    desembolsoFecha: op.desembolso?.fecha ?? null,
    desembolsoMonto: op.desembolso ? op.desembolso.monto.toString() : null,
    createdAt: op.createdAt,
    cuotasProyecto: op.cuotasProyecto.map(mapearCuota),
    garantias: op.garantias.map(mapearGarantia),
    reportesOriginador: op.reportesOriginador.map(mapearReporte),
    comentariosSupervision: op.comentariosSupervision.map((c) => ({
      id: c.id,
      operacionId: c.operacionId,
      mes: c.mes,
      texto: c.texto,
      avanceObraPct: c.avanceObraPct !== null ? c.avanceObraPct.toString() : null,
      unidadesVendidasPct: c.unidadesVendidasPct !== null ? c.unidadesVendidasPct.toString() : null,
      cobranzaVentasPct: c.cobranzaVentasPct !== null ? c.cobranzaVentasPct.toString() : null,
      esHechoRelevantePublicable: c.esHechoRelevantePublicable,
      tituloHechoRelevante: c.tituloHechoRelevante,
      autorId: c.autorId,
      autorNombre: c.autorNombre,
      autorCorreo: c.autorCorreo,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    })),
    alertasSupervision: op.alertasSupervision.map(mapearAlerta),
  };
}

export class RepositorioSupervisionPrisma implements RepositorioSupervision {
  async listarFondos(fondosPermitidosIds?: readonly string[]): Promise<FondoSupervisionRegistro[]> {
    if (fondosPermitidosIds && fondosPermitidosIds.length === 0) {
      return [];
    }
    const fondos = await prisma.fondo.findMany({
      where: fondosPermitidosIds ? { id: { in: [...fondosPermitidosIds] } } : undefined,
      include: INCLUDE_FONDO,
      orderBy: [{ estado: "asc" }, { nombre: "asc" }],
    });
    return fondos.map(mapearFondo);
  }

  async obtenerFondoPorId(fondoId: string): Promise<FondoSupervisionRegistro | null> {
    const fondo = await prisma.fondo.findUnique({
      where: { id: fondoId },
      include: INCLUDE_FONDO,
    });
    return fondo ? mapearFondo(fondo) : null;
  }

  async obtenerDatosCajaFondo(fondoId: string): Promise<DatosCajaFondoRegistro> {
    const [
      suscripciones,
      movimientos,
      aportes,
      desembolsos,
      abonosPagados,
      abonosProgramados,
      flujos,
    ] = await Promise.all([
      prisma.suscripcion.findMany({
        where: { fondoId },
        select: { participeId: true, montoComprometido: true },
      }),
      prisma.movimientoBancario.findMany({
        where: { cuenta: { fondoId } },
        select: { monto: true, moneda: true },
      }),
      prisma.aporte.findMany({
        where: { suscripcion: { fondoId } },
        select: { monto: true, moneda: true },
      }),
      prisma.desembolso.findMany({
        where: { operacion: { fondoId } },
        select: { monto: true, moneda: true },
      }),
      prisma.abono.findMany({
        where: { suscripcion: { fondoId }, estado: "PAGADO" },
        select: { monto: true, moneda: true },
      }),
      prisma.abono.findMany({
        where: { suscripcion: { fondoId }, estado: "PROGRAMADO" },
        select: { fechaProgramada: true, monto: true, moneda: true },
        orderBy: { fechaProgramada: "asc" },
      }),
      prisma.flujoMensual.findMany({
        where: { fondoId },
        select: { mes: true, flujoReal: true, moneda: true },
        orderBy: { mes: "desc" },
      }),
    ]);

    let compromisosTotal = new Prisma.Decimal(0);
    const participesUnicos = new Set<string>();
    for (const s of suscripciones) {
      compromisosTotal = compromisosTotal.plus(s.montoComprometido);
      participesUnicos.add(s.participeId);
    }

    return {
      compromisosTotal: compromisosTotal.toString(),
      cantidadParticipes: participesUnicos.size,
      movimientosBancarios: movimientos.map((m) => ({
        monto: m.monto.toString(),
        moneda: m.moneda as MonedaSupervision,
      })),
      aportes: aportes.map((a) => ({
        monto: a.monto.toString(),
        moneda: a.moneda as MonedaSupervision,
      })),
      desembolsos: desembolsos.map((d) => ({
        monto: d.monto.toString(),
        moneda: d.moneda as MonedaSupervision,
      })),
      abonosPagados: abonosPagados.map((a) => ({
        monto: a.monto.toString(),
        moneda: a.moneda as MonedaSupervision,
      })),
      abonosProgramados: abonosProgramados.map((a) => ({
        fechaProgramada: a.fechaProgramada,
        monto: a.monto.toString(),
        moneda: a.moneda as MonedaSupervision,
      })),
      flujosMensuales: flujos.map((f) => ({
        mes: f.mes,
        flujoReal: f.flujoReal.toString(),
        moneda: f.moneda as MonedaSupervision,
      })),
    };
  }

  async listarOperacionesSupervisadas(
    fondoIds?: readonly string[],
  ): Promise<OperacionSupervisionRegistro[]> {
    if (fondoIds && fondoIds.length === 0) {
      return [];
    }
    const operaciones = await prisma.operacion.findMany({
      where: {
        fondoId: fondoIds ? { in: [...fondoIds] } : { not: null },
        OR: [{ etapa: "DESEMBOLSADO" }, { estado: { in: ["VIGENTE", "EN_VIGILANCIA", "PAGADA"] } }],
      },
      include: INCLUDE_OPERACION,
      orderBy: [{ nombre: "asc" }],
    });
    return operaciones
      .map(mapearOperacion)
      .filter((item): item is OperacionSupervisionRegistro => item !== null);
  }

  async obtenerOperacionPorId(operacionId: string): Promise<OperacionSupervisionRegistro | null> {
    const op = await prisma.operacion.findUnique({
      where: { id: operacionId },
      include: INCLUDE_OPERACION,
    });
    return op ? mapearOperacion(op) : null;
  }

  async obtenerCuotaPorId(
    cuotaId: string,
  ): Promise<(CuotaProyectoRegistro & { fondoId: string }) | null> {
    const cuota = await prisma.cuotaProyecto.findUnique({
      where: { id: cuotaId },
      include: {
        operacion: { select: { fondoId: true } },
      },
    });
    if (!cuota || !cuota.operacion.fondoId) return null;
    return {
      ...mapearCuota(cuota),
      fondoId: cuota.operacion.fondoId,
    };
  }

  async obtenerGarantiaPorId(
    garantiaId: string,
  ): Promise<(GarantiaRegistro & { fondoId: string }) | null> {
    const g = await prisma.garantia.findUnique({
      where: { id: garantiaId },
      include: {
        operacion: { select: { fondoId: true } },
      },
    });
    if (!g || !g.operacion.fondoId) return null;
    return {
      ...mapearGarantia(g),
      fondoId: g.operacion.fondoId,
    };
  }

  async obtenerReportePorId(
    reporteId: string,
  ): Promise<(ReporteOriginadorRegistro & { fondoId: string }) | null> {
    const r = await prisma.reporteOriginador.findUnique({
      where: { id: reporteId },
      include: {
        documento: true,
        operacion: { select: { fondoId: true } },
      },
    });
    if (!r || !r.operacion.fondoId) return null;
    return {
      ...mapearReporte(r),
      fondoId: r.operacion.fondoId,
    };
  }

  async obtenerDocumentoPorId(documentoId: string): Promise<DocumentoSupervisionRegistro | null> {
    const doc = await prisma.documento.findUnique({ where: { id: documentoId } });
    return doc ? mapearDocumento(doc) : null;
  }

  async obtenerAlertaPorId(alertaId: string): Promise<AlertaSupervisionRegistro | null> {
    const alerta = await prisma.alertaSupervision.findUnique({ where: { id: alertaId } });
    return alerta ? mapearAlerta(alerta) : null;
  }

  async obtenerBitacoraProyecto(operacionId: string): Promise<BitacoraSupervisionRegistro[]> {
    const logs = await prisma.auditLog.findMany({
      where: {
        OR: [
          { entityType: "operacion", entityId: operacionId },
          { metadata: { path: ["operacionId"], equals: operacionId } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return logs.map((l) => ({
      id: l.id,
      action: l.action,
      actorEmail: l.actorEmail,
      entityType: l.entityType,
      entityId: l.entityId,
      metadata:
        l.metadata && typeof l.metadata === "object" && !Array.isArray(l.metadata)
          ? (l.metadata as Record<string, unknown>)
          : null,
      createdAt: l.createdAt,
    }));
  }

  async guardarConfiguracionLtv(
    data: {
      fondoId: string;
      ltvAlertaPct: string;
      ltvTopePct: string;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<ConfiguracionSupervisionRegistro> {
    return prisma.$transaction(async (tx) => {
      const guardado = await tx.configuracionSupervisionFondo.upsert({
        where: { fondoId: data.fondoId },
        create: {
          fondoId: data.fondoId,
          ltvAlertaPct: new Prisma.Decimal(data.ltvAlertaPct),
          ltvTopePct: new Prisma.Decimal(data.ltvTopePct),
          actualizadoPorId: data.actualizadoPorId,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
        },
        update: {
          ltvAlertaPct: new Prisma.Decimal(data.ltvAlertaPct),
          ltvTopePct: new Prisma.Decimal(data.ltvTopePct),
          actualizadoPorId: data.actualizadoPorId,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria, guardado.fondoId);
      return {
        fondoId: guardado.fondoId,
        ltvAlertaPct: guardado.ltvAlertaPct.toString(),
        ltvTopePct: guardado.ltvTopePct.toString(),
        actualizadoPorCorreo: guardado.actualizadoPorCorreo,
        updatedAt: guardado.updatedAt,
      };
    });
  }

  async crearCuota(
    data: {
      operacionId: string;
      numero: number;
      fechaVencimiento: Date;
      capital: string;
      interes: string;
      moneda: MonedaSupervision;
      estado: "PENDIENTE" | "PAGADA" | "ATRASADA";
      registradoPorId: string;
      registradoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<CuotaProyectoRegistro> {
    return prisma.$transaction(async (tx) => {
      const cuota = await tx.cuotaProyecto.create({
        data: {
          operacionId: data.operacionId,
          numero: data.numero,
          fechaVencimiento: data.fechaVencimiento,
          capital: new Prisma.Decimal(data.capital),
          interes: new Prisma.Decimal(data.interes),
          moneda: data.moneda,
          estado: data.estado,
          registradoPorId: data.registradoPorId,
          registradoPorCorreo: data.registradoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria, cuota.id);
      return mapearCuota(cuota);
    });
  }

  async registrarPagoCuota(
    cuotaId: string,
    data: {
      pagadoEn: Date;
      montoPagado: string;
      referenciaPago: string | null;
      registradoPorId: string;
      registradoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<CuotaProyectoRegistro> {
    return prisma.$transaction(async (tx) => {
      const cuota = await tx.cuotaProyecto.update({
        where: { id: cuotaId },
        data: {
          pagadoEn: data.pagadoEn,
          montoPagado: new Prisma.Decimal(data.montoPagado),
          referenciaPago: data.referenciaPago,
          estado: "PAGADA",
          registradoPorId: data.registradoPorId,
          registradoPorCorreo: data.registradoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria, cuota.id);
      return mapearCuota(cuota);
    });
  }

  async crearGarantia(
    data: {
      operacionId: string;
      tipo: GarantiaRegistro["tipo"];
      titulo: string;
      detalle: string;
      moneda: MonedaSupervision | null;
      valorDeclarado: string | null;
      tasacionVigente: string | null;
      fechaTasacion: Date | null;
      venceTasacionEn: Date | null;
      vencePolizaORenuevaEn: Date | null;
      estado: GarantiaRegistro["estado"];
      computaEnLtv: boolean;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<GarantiaRegistro> {
    return prisma.$transaction(async (tx) => {
      const garantia = await tx.garantia.create({
        data: {
          operacionId: data.operacionId,
          tipo: data.tipo,
          titulo: data.titulo,
          detalle: data.detalle,
          moneda: data.moneda,
          valorDeclarado: data.valorDeclarado ? new Prisma.Decimal(data.valorDeclarado) : null,
          tasacionVigente: data.tasacionVigente ? new Prisma.Decimal(data.tasacionVigente) : null,
          fechaTasacion: data.fechaTasacion,
          venceTasacionEn: data.venceTasacionEn,
          vencePolizaORenuevaEn: data.vencePolizaORenuevaEn,
          estado: data.estado,
          computaEnLtv: data.computaEnLtv,
          actualizadoPorId: data.actualizadoPorId,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria, garantia.id);
      return mapearGarantia(garantia);
    });
  }

  async actualizarGarantia(
    garantiaId: string,
    data: {
      tipo: GarantiaRegistro["tipo"];
      titulo: string;
      detalle: string;
      moneda: MonedaSupervision | null;
      valorDeclarado: string | null;
      tasacionVigente: string | null;
      fechaTasacion: Date | null;
      venceTasacionEn: Date | null;
      vencePolizaORenuevaEn: Date | null;
      estado: GarantiaRegistro["estado"];
      computaEnLtv: boolean;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<GarantiaRegistro> {
    return prisma.$transaction(async (tx) => {
      const garantia = await tx.garantia.update({
        where: { id: garantiaId },
        data: {
          tipo: data.tipo,
          titulo: data.titulo,
          detalle: data.detalle,
          moneda: data.moneda,
          valorDeclarado: data.valorDeclarado ? new Prisma.Decimal(data.valorDeclarado) : null,
          tasacionVigente: data.tasacionVigente ? new Prisma.Decimal(data.tasacionVigente) : null,
          fechaTasacion: data.fechaTasacion,
          venceTasacionEn: data.venceTasacionEn,
          vencePolizaORenuevaEn: data.vencePolizaORenuevaEn,
          estado: data.estado,
          computaEnLtv: data.computaEnLtv,
          actualizadoPorId: data.actualizadoPorId,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria, garantia.id);
      return mapearGarantia(garantia);
    });
  }

  async crearReporteOriginador(
    data: {
      operacionId: string;
      periodo: string;
      nombre: string;
      subidoPorNombre: string | null;
      subidoPorId: string;
      estadoRevision: ReporteOriginadorRegistro["estadoRevision"];
      documento: {
        fondoId: string;
        codigoDocumento: string;
        nombre: string;
        nombreArchivo: string;
        mimeType: string;
        tamanoBytes: number;
        ruta: string;
        hashSha256: string;
        subidoPorId: string;
        subidoPorCorreo: string;
      } | null;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<ReporteOriginadorRegistro> {
    return prisma.$transaction(async (tx) => {
      let documentoId: string | null = null;
      if (data.documento) {
        const doc = await tx.documento.create({
          data: {
            fondoId: data.documento.fondoId,
            codigoDocumento: data.documento.codigoDocumento,
            tipo: "REPORTE",
            nombre: data.documento.nombre,
            nombreArchivo: data.documento.nombreArchivo,
            mimeType: data.documento.mimeType,
            tamanoBytes: data.documento.tamanoBytes,
            version: 1,
            esActual: true,
            ruta: data.documento.ruta,
            hashSha256: data.documento.hashSha256,
            visibleParaInversionistas: false,
            subidoPorId: data.documento.subidoPorId,
            subidoPorCorreo: data.documento.subidoPorCorreo,
          },
        });
        documentoId = doc.id;
      }

      const reporte = await tx.reporteOriginador.create({
        data: {
          operacionId: data.operacionId,
          periodo: data.periodo,
          nombre: data.nombre,
          subidoPorNombre: data.subidoPorNombre,
          subidoPorId: data.subidoPorId,
          documentoId,
          estadoRevision: data.estadoRevision,
        },
        include: { documento: true },
      });

      await escribirAuditoriaTx(
        tx,
        {
          ...auditoria,
          metadata: {
            ...(auditoria.metadata ?? {}),
            documentoId,
          },
        },
        reporte.id,
      );
      return mapearReporte(reporte);
    });
  }

  async revisarReporteOriginador(
    reporteId: string,
    data: {
      estadoRevision: ReporteOriginadorRegistro["estadoRevision"];
      observacionRevision: string | null;
      revisadoPorId: string;
      revisadoPorCorreo: string;
      revisadoEn: Date;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<ReporteOriginadorRegistro> {
    return prisma.$transaction(async (tx) => {
      const reporte = await tx.reporteOriginador.update({
        where: { id: reporteId },
        data: {
          estadoRevision: data.estadoRevision,
          observacionRevision: data.observacionRevision,
          revisadoPorId: data.revisadoPorId,
          revisadoPorCorreo: data.revisadoPorCorreo,
          revisadoEn: data.revisadoEn,
        },
        include: { documento: true },
      });
      await escribirAuditoriaTx(tx, auditoria, reporte.id);
      return mapearReporte(reporte);
    });
  }

  async crearComentarioSupervision(
    data: {
      operacionId: string;
      mes: string;
      texto: string;
      avanceObraPct: string | null;
      unidadesVendidasPct: string | null;
      cobranzaVentasPct: string | null;
      esHechoRelevantePublicable: boolean;
      tituloHechoRelevante: string | null;
      autorId: string;
      autorNombre: string;
      autorCorreo: string;
    },
    auditorias: RegistroAuditoriaSupervision[],
  ) {
    return prisma.$transaction(async (tx) => {
      const comentario = await tx.comentarioSupervision.create({
        data: {
          operacionId: data.operacionId,
          mes: data.mes,
          texto: data.texto,
          avanceObraPct: data.avanceObraPct ? new Prisma.Decimal(data.avanceObraPct) : null,
          unidadesVendidasPct: data.unidadesVendidasPct
            ? new Prisma.Decimal(data.unidadesVendidasPct)
            : null,
          cobranzaVentasPct: data.cobranzaVentasPct
            ? new Prisma.Decimal(data.cobranzaVentasPct)
            : null,
          esHechoRelevantePublicable: data.esHechoRelevantePublicable,
          tituloHechoRelevante: data.tituloHechoRelevante,
          autorId: data.autorId,
          autorNombre: data.autorNombre,
          autorCorreo: data.autorCorreo,
        },
      });
      for (const aud of auditorias) {
        await escribirAuditoriaTx(tx, aud, comentario.id);
      }
      return {
        id: comentario.id,
        operacionId: comentario.operacionId,
        mes: comentario.mes,
        texto: comentario.texto,
        avanceObraPct:
          comentario.avanceObraPct !== null ? comentario.avanceObraPct.toString() : null,
        unidadesVendidasPct:
          comentario.unidadesVendidasPct !== null
            ? comentario.unidadesVendidasPct.toString()
            : null,
        cobranzaVentasPct:
          comentario.cobranzaVentasPct !== null ? comentario.cobranzaVentasPct.toString() : null,
        esHechoRelevantePublicable: comentario.esHechoRelevantePublicable,
        tituloHechoRelevante: comentario.tituloHechoRelevante,
        autorId: comentario.autorId,
        autorNombre: comentario.autorNombre,
        autorCorreo: comentario.autorCorreo,
        createdAt: comentario.createdAt,
        updatedAt: comentario.updatedAt,
      };
    });
  }

  async aplicarSincronizacionAlertas(
    fondoId: string,
    operacionId: string,
    plan: {
      crear: AlertaEvaluada[];
      actualizar: Array<{ id: string; mensaje: string; severidad: SeveridadAlertaCodigo }>;
      resolverIds: string[];
    },
    ahora: Date,
    auditoria: RegistroAuditoriaSupervision | null,
  ): Promise<AlertaSupervisionRegistro[]> {
    return prisma.$transaction(async (tx) => {
      if (plan.crear.length > 0) {
        await tx.alertaSupervision.createMany({
          data: plan.crear.map((a) => ({
            fondoId,
            operacionId,
            tipo: a.tipo,
            claveUnica: a.claveUnica,
            mensaje: a.mensaje,
            severidad: a.severidad,
            estado: "ACTIVA" as const,
            detectadaEn: ahora,
          })),
          skipDuplicates: true,
        });
      }

      for (const upd of plan.actualizar) {
        await tx.alertaSupervision.update({
          where: { id: upd.id },
          data: {
            mensaje: upd.mensaje,
            severidad: upd.severidad,
          },
        });
      }

      if (plan.resolverIds.length > 0) {
        await tx.alertaSupervision.updateMany({
          where: { id: { in: plan.resolverIds }, estado: "ACTIVA" },
          data: { estado: "ATENDIDA", resueltaEn: ahora },
        });
      }

      if (auditoria) {
        await escribirAuditoriaTx(tx, auditoria, operacionId);
      }

      const todas = await tx.alertaSupervision.findMany({
        where: { operacionId },
        orderBy: { detectadaEn: "desc" },
      });
      return todas.map(mapearAlerta);
    });
  }

  async marcarAlertaAtendida(
    data: {
      alertaId: string | null;
      fondoId: string;
      operacionId: string;
      claveUnica: string;
      tipo: AlertaSupervisionRegistro["tipo"];
      mensaje: string;
      severidad: SeveridadAlertaCodigo;
      resueltaEn: Date;
    },
    auditoria: RegistroAuditoriaSupervision,
  ): Promise<AlertaSupervisionRegistro> {
    return prisma.$transaction(async (tx) => {
      const alerta = data.alertaId
        ? await tx.alertaSupervision.update({
            where: { id: data.alertaId },
            data: { estado: "ATENDIDA", resueltaEn: data.resueltaEn },
          })
        : await tx.alertaSupervision.upsert({
            where: { claveUnica: data.claveUnica },
            create: {
              fondoId: data.fondoId,
              operacionId: data.operacionId,
              tipo: data.tipo,
              claveUnica: data.claveUnica,
              mensaje: data.mensaje,
              severidad: data.severidad,
              estado: "ATENDIDA",
              detectadaEn: data.resueltaEn,
              resueltaEn: data.resueltaEn,
            },
            update: {
              estado: "ATENDIDA",
              resueltaEn: data.resueltaEn,
            },
          });
      await escribirAuditoriaTx(tx, auditoria, alerta.id);
      return mapearAlerta(alerta);
    });
  }

  async registrarAuditoria(auditoria: RegistroAuditoriaSupervision): Promise<void> {
    await prisma.auditLog.create({
      data: {
        actorId: auditoria.actorId,
        actorEmail: auditoria.actorEmail,
        action: auditoria.action,
        entityType: auditoria.entityType,
        entityId: auditoria.entityId,
        metadata: convertirMetadataJson(auditoria.metadata),
        ipAddress: auditoria.ipAddress ?? null,
      },
    });
  }
}
