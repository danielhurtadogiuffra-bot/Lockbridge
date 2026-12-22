import { Prisma } from "@prisma/client";
import { ETIQUETA_ROL } from "../../lib/acceso";
import { type DatosBaseFondoAnio, enmascararCuenta, enmascararDocumento } from "../../lib/reportes";
import { prisma } from "../auth/prisma";
import type {
  DocumentoMemoriaPersistido,
  FondoResumenReporteDTO,
  PublicarDocumentoMemoriaTxInput,
  RegistroAuditoriaReporteInput,
  RepositorioReportes,
} from "./types";

function convertirMetadataJson(
  metadata: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!metadata) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

function esDocumentoAuditadoDeAnio(
  doc: { codigoDocumento: string; nombre: string },
  anio: number,
): boolean {
  const texto = `${doc.codigoDocumento} ${doc.nombre}`;
  const patron = new RegExp(`auditad.*\\b${anio}\\b|\\b${anio}\\b.*auditad`, "i");
  return patron.test(texto);
}

function obtenerAnioActualLima(): number {
  const anio = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
  }).format(new Date());
  return Number.parseInt(anio, 10) || 2026;
}

export class RepositorioReportesPrisma implements RepositorioReportes {
  async listarFondos(fondosIds?: readonly string[]): Promise<FondoResumenReporteDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    return prisma.fondo.findMany({
      where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
      orderBy: { codigo: "asc" },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        moneda: true,
      },
    });
  }

  async obtenerDatosBaseFondoAnio(
    fondoId: string,
    anio: number,
  ): Promise<DatosBaseFondoAnio | null> {
    const fondo = await prisma.fondo.findUnique({
      where: { id: fondoId },
      include: {
        cuentasBancarias: {
          orderBy: { createdAt: "asc" },
          select: {
            banco: true,
            moneda: true,
            numeroEnmascarado: true,
          },
        },
      },
    });

    if (!fondo) {
      return null;
    }

    const inicioAnio = new Date(Date.UTC(anio, 0, 1, 0, 0, 0, 0));
    const finAnio = new Date(Date.UTC(anio, 11, 31, 23, 59, 59, 999));
    const prefijoAnio = `${anio}-`;
    const codigoMemoria = `MEMORIA-ANUAL-${anio}`;

    const [
      asignacionesComite,
      sesionesComite,
      actasComite,
      operaciones,
      comentariosPublicables,
      suscripciones,
      valoresCuota,
      cierresMensuales,
      flujosMensuales,
      documentosFondo,
    ] = await Promise.all([
      prisma.asignacionFondo.findMany({
        where: { fondoId, rol: "COMITE" },
        include: { usuario: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.sesionComite.findMany({
        where: {
          fondoId,
          fechaProgramada: { gte: inicioAnio, lte: finAnio },
        },
        include: {
          _count: { select: { operaciones: true } },
        },
        orderBy: { fechaProgramada: "asc" },
      }),
      prisma.actaComite.findMany({
        where: {
          sesion: { fondoId },
          esVigente: true,
          emitidaEn: { gte: inicioAnio, lte: finAnio },
        },
        include: {
          sesion: { select: { titulo: true } },
          operacion: { select: { nombre: true } },
        },
        orderBy: { emitidaEn: "asc" },
      }),
      prisma.operacion.findMany({
        where: { fondoId },
        include: {
          originador: { select: { razonSocial: true, ruc: true } },
          desembolso: { select: { fecha: true } },
          cuotasProyecto: {
            select: { fechaVencimiento: true, capital: true, estado: true },
            orderBy: { fechaVencimiento: "asc" },
          },
          garantias: {
            select: { estado: true, tasacionVigente: true, computaEnLtv: true },
          },
        },
        orderBy: { nombre: "asc" },
      }),
      prisma.comentarioSupervision.findMany({
        where: {
          operacion: { fondoId },
          esHechoRelevantePublicable: true,
          mes: { startsWith: prefijoAnio },
        },
        include: {
          operacion: { select: { nombre: true } },
        },
        orderBy: [{ mes: "asc" }, { createdAt: "asc" }],
      }),
      prisma.suscripcion.findMany({
        where: { fondoId },
        include: {
          participe: {
            select: {
              nombre: true,
              tipoPersona: true,
              documentoEnmascarado: true,
              bancoAbono: true,
              numeroCuentaAbono: true,
            },
          },
          aportes: {
            select: { fecha: true, moneda: true, monto: true, cuotasEmitidas: true },
            orderBy: { fecha: "asc" },
          },
          abonos: {
            include: {
              itemsCorrida: {
                select: { retencionIr: true, netoAPagar: true },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
            orderBy: { fechaProgramada: "asc" },
          },
        },
        orderBy: { fecha: "asc" },
      }),
      prisma.valorCuota.findMany({
        where: { fondoId, fecha: { lte: finAnio } },
        orderBy: { fecha: "asc" },
      }),
      prisma.cierreMensual.findMany({
        where: { fondoId, mes: { startsWith: prefijoAnio } },
        orderBy: [{ mes: "asc" }, { version: "asc" }],
      }),
      prisma.flujoMensual.findMany({
        where: { fondoId, mes: { startsWith: prefijoAnio } },
        orderBy: { mes: "asc" },
      }),
      prisma.documento.findMany({
        where: { fondoId },
        orderBy: [{ createdAt: "desc" }, { version: "desc" }],
        select: {
          id: true,
          codigoDocumento: true,
          tipo: true,
          nombre: true,
          nombreArchivo: true,
          version: true,
          esActual: true,
          visibleParaInversionistas: true,
          tamanoBytes: true,
          hashSha256: true,
          subidoPorCorreo: true,
          createdAt: true,
        },
      }),
    ]);

    const reglamentoActual =
      documentosFondo.find((d) => d.esActual && d.tipo === "REGLAMENTO") ?? null;
    const estadosAuditadosDoc =
      documentosFondo.find((d) => d.esActual && esDocumentoAuditadoDeAnio(d, anio)) ?? null;
    const memoriasPublicadas = documentosFondo
      .filter((d) => d.codigoDocumento === codigoMemoria)
      .sort((a, b) => b.version - a.version);

    const aniosSet = new Set<number>([2025, 2026, 2027, obtenerAnioActualLima(), anio]);
    for (const vc of valoresCuota) {
      aniosSet.add(vc.fecha.getUTCFullYear());
    }
    const aniosDisponibles = Array.from(aniosSet).sort((a, b) => b - a);

    const fechaCorte =
      valoresCuota
        .filter((vc) => vc.fecha.getUTCFullYear() === anio)
        .reduce<Date | null>(
          (max, vc) => (!max || vc.fecha.getTime() > max.getTime() ? vc.fecha : max),
          null,
        ) ?? new Date();

    return {
      anio,
      fechaCorte,
      fondo: {
        id: fondo.id,
        codigo: fondo.codigo,
        nombre: fondo.nombre,
        moneda: fondo.moneda,
        tipoRenta: fondo.tipoRenta,
        estado: fondo.estado,
        fechaInicio: fondo.fechaInicio,
        plazoMeses: fondo.plazoMeses,
        tasaObjetivo: fondo.tasaObjetivo.toString(),
        cuentasBancarias: fondo.cuentasBancarias.map((c) => ({
          banco: c.banco,
          moneda: c.moneda,
          numeroEnmascarado: enmascararCuenta(c.numeroEnmascarado),
        })),
      },
      reglamentoActual,
      estadosAuditadosDoc,
      miembrosComite: asignacionesComite.map((a) => ({
        nombre: a.usuario.name,
        rolEtiqueta: ETIQUETA_ROL[a.rol],
      })),
      sesionesComite: sesionesComite.map((s) => ({
        id: s.id,
        titulo: s.titulo,
        fechaProgramada: s.fechaProgramada,
        estado: s.estado,
        quorumConfirmado: s.quorumConfirmado,
        cantidadMiembrosPresentes: s.miembrosPresentesIds.length,
        cantidadOperaciones: s._count.operaciones,
      })),
      actasComite: actasComite.map((a) => ({
        id: a.id,
        codigoActa: a.codigoActa,
        sesionTitulo: a.sesion.titulo,
        operacionNombre: a.operacion.nombre,
        resultado: a.resultado,
        condiciones: a.condiciones,
        votosAprobar: a.votosAprobar,
        votosCondiciones: a.votosCondiciones,
        votosRechazar: a.votosRechazar,
        emitidaEn: a.emitidaEn,
      })),
      operaciones: operaciones.map((op) => ({
        id: op.id,
        nombre: op.nombre,
        tipo: op.tipo,
        estado: op.estado,
        moneda: op.moneda,
        monto: op.monto.toString(),
        ltv: op.ltv ? op.ltv.toString() : null,
        plazoMeses: op.plazoMeses,
        originadorNombre: op.originador?.razonSocial ?? null,
        originadorRuc: op.originador?.ruc ?? null,
        desembolsoFecha: op.desembolso?.fecha ?? null,
        cuotasProyecto: op.cuotasProyecto.map((c) => ({
          fechaVencimiento: c.fechaVencimiento,
          capital: c.capital.toString(),
          estado: c.estado,
        })),
        garantias: op.garantias.map((g) => ({
          estado: g.estado,
          tasacionVigente: g.tasacionVigente ? g.tasacionVigente.toString() : null,
          computaEnLtv: g.computaEnLtv,
        })),
      })),
      hechosRelevantes: comentariosPublicables.map((c) => ({
        id: c.id,
        mes: c.mes,
        operacionNombre: c.operacion.nombre,
        titulo: c.tituloHechoRelevante?.trim() || "Hecho relevante",
        texto: c.texto,
        autorNombre: c.autorNombre,
        createdAt: c.createdAt,
      })),
      suscripciones: suscripciones.map((s) => ({
        id: s.id,
        fecha: s.fecha,
        moneda: s.moneda,
        montoComprometido: s.montoComprometido.toString(),
        cuotas: s.cuotas.toString(),
        participeNombre: s.participe.nombre,
        participeTipoPersona: s.participe.tipoPersona,
        participeDocumentoEnmascarado: enmascararDocumento(s.participe.documentoEnmascarado),
        participeBancoAbono: s.participe.bancoAbono,
        participeNumeroCuentaAbono: s.participe.numeroCuentaAbono
          ? enmascararCuenta(s.participe.numeroCuentaAbono)
          : null,
        aportes: s.aportes.map((a) => ({
          fecha: a.fecha,
          moneda: a.moneda,
          monto: a.monto.toString(),
          cuotasEmitidas: a.cuotasEmitidas.toString(),
        })),
        abonos: s.abonos.map((ab) => ({
          id: ab.id,
          fechaProgramada: ab.fechaProgramada,
          fechaPagada: ab.fechaPagada,
          tipo: ab.tipo,
          moneda: ab.moneda,
          monto: ab.monto.toString(),
          estado: ab.estado,
          retencionIr: ab.itemsCorrida[0] ? ab.itemsCorrida[0].retencionIr.toString() : null,
          netoAPagar: ab.itemsCorrida[0] ? ab.itemsCorrida[0].netoAPagar.toString() : null,
        })),
      })),
      valoresCuotaHistorico: valoresCuota.map((vc) => ({
        fecha: vc.fecha,
        moneda: vc.moneda,
        valor: vc.valor.toString(),
      })),
      cierresMensuales: cierresMensuales.map((c) => ({
        mes: c.mes,
        version: c.version,
        moneda: c.moneda,
        patrimonioNeto: c.patrimonioNeto.toString(),
        numeroCuotas: c.numeroCuotas.toString(),
        valorCuota: c.valorCuota.toString(),
        estado: c.estado,
        aprobadoPorCorreo: c.aprobadoPorCorreo,
        aprobadoEn: c.aprobadoEn,
        observaciones: c.observaciones,
      })),
      flujosMensuales: flujosMensuales.map((f) => ({
        mes: f.mes,
        moneda: f.moneda,
        flujoProyectado: f.flujoProyectado.toString(),
        flujoReal: f.flujoReal.toString(),
        comentario: f.comentario,
      })),
      memoriasPublicadas,
      aniosDisponibles,
    };
  }

  async publicarDocumentoMemoriaTx(
    input: PublicarDocumentoMemoriaTxInput,
  ): Promise<DocumentoMemoriaPersistido> {
    return prisma.$transaction(
      async (tx) => {
        const agregado = await tx.documento.aggregate({
          where: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
          },
          _max: { version: true },
        });

        const versionAnterior = agregado._max.version ?? 0;
        const versionNueva = versionAnterior + 1;

        await tx.documento.updateMany({
          where: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
            esActual: true,
          },
          data: { esActual: false },
        });

        const creado = await tx.documento.create({
          data: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
            tipo: "REPORTE",
            nombre: input.nombre,
            nombreArchivo: input.nombreArchivo,
            mimeType: input.mimeType,
            tamanoBytes: input.tamanoBytes,
            version: versionNueva,
            esActual: true,
            ruta: input.ruta,
            hashSha256: input.hashSha256,
            visibleParaInversionistas: true,
            subidoPorId: input.subidoPorId,
            subidoPorCorreo: input.subidoPorCorreo,
          },
          select: {
            id: true,
            codigoDocumento: true,
            tipo: true,
            nombre: true,
            nombreArchivo: true,
            version: true,
            esActual: true,
            visibleParaInversionistas: true,
            tamanoBytes: true,
            hashSha256: true,
            subidoPorCorreo: true,
            createdAt: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.subidoPorId,
            actorEmail: input.subidoPorCorreo || null,
            action: "REPORTE_MEMORIA_PUBLICADO",
            entityType: "documento",
            entityId: creado.id,
            metadata: convertirMetadataJson({
              fondoId: input.fondoId,
              anio: input.anio,
              codigoDocumento: input.codigoDocumento,
              versionAnterior,
              versionNueva,
              nombreArchivo: input.nombreArchivo,
              tamanoBytes: input.tamanoBytes,
              hashSha256: input.hashSha256,
              visibleParaInversionistas: true,
            }),
            ipAddress: input.ipAddress ?? null,
          },
        });

        return creado;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async registrarAuditoria(input: RegistroAuditoriaReporteInput): Promise<void> {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: convertirMetadataJson(input.metadata),
        ipAddress: input.ipAddress ?? null,
      },
    });
  }
}
