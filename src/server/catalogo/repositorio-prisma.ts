import { Prisma } from "@prisma/client";
import type { EstadoAltaCatalogo } from "../../lib/catalogo";
import { prisma } from "../auth/prisma";
import type {
  DetalleOperativoFondoInterno,
  DocumentoCatalogoArchivoInterno,
  FondoParaEdicionInterno,
  FondoPublicadoInterno,
  GuardarFichaPersistidaInput,
  RegistroAuditoriaCatalogo,
  RepositorioCatalogo,
} from "./types";

function convertirMetadataJson(
  metadata: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!metadata) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

function mapearFondoPublicado(
  registro: Prisma.FichaPublicaFondoGetPayload<{
    include: {
      fondo: {
        select: {
          id: true;
          codigo: true;
          nombre: true;
          moneda: true;
          tipoRenta: true;
          estado: true;
        };
      };
    };
  }>,
): FondoPublicadoInterno {
  return {
    fondoId: registro.fondo.id,
    codigo: registro.fondo.codigo,
    nombre: registro.fondo.nombre,
    monedaFondo: registro.fondo.moneda,
    tipoRenta: registro.fondo.tipoRenta,
    estado: registro.fondo.estado,
    ficha: {
      id: registro.id,
      publicado: registro.publicado,
      resumenCorto: registro.resumenCorto,
      tesis: registro.tesis,
      estructura: registro.estructura,
      preguntasFrecuentesJson: registro.preguntasFrecuentesJson,
      montoMinimo: registro.montoMinimo.toFixed(2),
      moneda: registro.moneda,
      rentabilidadObjetivoPct: registro.rentabilidadObjetivoPct.toFixed(2),
      plazoMeses: registro.plazoMeses,
      trackRecordResumen: registro.trackRecordResumen,
      frecuenciaPagos: registro.frecuenciaPagos,
      publicadoEn: registro.publicadoEn,
      actualizadoPorCorreo: registro.actualizadoPorCorreo,
      updatedAt: registro.updatedAt,
    },
  };
}

function mapearFondoParaEdicion(
  fondo: Prisma.FondoGetPayload<{
    select: {
      id: true;
      codigo: true;
      nombre: true;
      moneda: true;
      plazoMeses: true;
      tasaObjetivo: true;
      fichaPublica: true;
    };
  }>,
): FondoParaEdicionInterno {
  return {
    id: fondo.id,
    codigo: fondo.codigo,
    nombre: fondo.nombre,
    moneda: fondo.moneda,
    plazoMeses: fondo.plazoMeses,
    tasaObjetivo: fondo.tasaObjetivo.toFixed(2),
    fichaPublica: fondo.fichaPublica
      ? {
          id: fondo.fichaPublica.id,
          publicado: fondo.fichaPublica.publicado,
          resumenCorto: fondo.fichaPublica.resumenCorto,
          tesis: fondo.fichaPublica.tesis,
          estructura: fondo.fichaPublica.estructura,
          preguntasFrecuentesJson: fondo.fichaPublica.preguntasFrecuentesJson,
          montoMinimo: fondo.fichaPublica.montoMinimo.toFixed(2),
          moneda: fondo.fichaPublica.moneda,
          rentabilidadObjetivoPct: fondo.fichaPublica.rentabilidadObjetivoPct.toFixed(2),
          plazoMeses: fondo.fichaPublica.plazoMeses,
          trackRecordResumen: fondo.fichaPublica.trackRecordResumen,
          frecuenciaPagos: fondo.fichaPublica.frecuenciaPagos,
          publicadoEn: fondo.fichaPublica.publicadoEn,
          actualizadoPorCorreo: fondo.fichaPublica.actualizadoPorCorreo,
          updatedAt: fondo.fichaPublica.updatedAt,
        }
      : null,
  };
}

export class RepositorioCatalogoPrisma implements RepositorioCatalogo {
  async listarFondosPublicados(): Promise<FondoPublicadoInterno[]> {
    const registros = await prisma.fichaPublicaFondo.findMany({
      where: { publicado: true },
      include: {
        fondo: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
            moneda: true,
            tipoRenta: true,
            estado: true,
          },
        },
      },
      orderBy: [{ fondo: { estado: "asc" } }, { fondo: { codigo: "asc" } }],
    });
    return registros.map(mapearFondoPublicado);
  }

  async obtenerFondoPublicadoPorCodigo(codigo: string): Promise<FondoPublicadoInterno | null> {
    const limpio = codigo.trim();
    if (!limpio) {
      return null;
    }

    const registro = await prisma.fichaPublicaFondo.findFirst({
      where: {
        publicado: true,
        fondo: {
          codigo: {
            equals: limpio,
            mode: "insensitive",
          },
        },
      },
      include: {
        fondo: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
            moneda: true,
            tipoRenta: true,
            estado: true,
          },
        },
      },
    });
    return registro ? mapearFondoPublicado(registro) : null;
  }

  async obtenerEstadoAltaUsuario(usuarioId: string): Promise<EstadoAltaCatalogo | null> {
    const ficha = await prisma.fichaCliente.findUnique({
      where: { usuarioId },
      select: { estadoAlta: true },
    });
    return ficha ? ficha.estadoAlta : null;
  }

  async obtenerDetalleOperativoFondo(fondoId: string): Promise<DetalleOperativoFondoInterno> {
    // Nunca se consultan Participe, Suscripcion, Aporte ni Abono: solo operaciones, garantías y documentos publicables.
    const [config, operaciones, documentos] = await Promise.all([
      prisma.configuracionSupervisionFondo.findUnique({
        where: { fondoId },
        select: {
          ltvAlertaPct: true,
          ltvTopePct: true,
        },
      }),
      prisma.operacion.findMany({
        where: {
          fondoId,
          OR: [{ estado: { in: ["VIGENTE", "EN_VIGILANCIA"] } }, { etapa: "DESEMBOLSADO" }],
        },
        select: {
          id: true,
          nombre: true,
          tipo: true,
          estado: true,
          moneda: true,
          monto: true,
          plazoMeses: true,
          tasaAnual: true,
          tirProyecto: true,
          ltv: true,
          garantiaResumen: true,
          originador: {
            select: {
              razonSocial: true,
            },
          },
          garantias: {
            where: {
              estado: { not: "LIBERADA" },
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: {
              id: true,
              tipo: true,
              titulo: true,
              detalle: true,
              moneda: true,
              valorDeclarado: true,
              tasacionVigente: true,
              fechaTasacion: true,
              estado: true,
              computaEnLtv: true,
            },
          },
          cuotasProyecto: {
            orderBy: [{ numero: "asc" }],
            select: {
              numero: true,
              fechaVencimiento: true,
              capital: true,
              interes: true,
              moneda: true,
              estado: true,
              pagadoEn: true,
            },
          },
        },
        orderBy: [{ monto: "desc" }, { id: "asc" }],
      }),
      prisma.documento.findMany({
        where: {
          fondoId,
          esActual: true,
          visibleParaInversionistas: true,
        },
        orderBy: [{ tipo: "asc" }, { createdAt: "desc" }],
        select: {
          id: true,
          codigoDocumento: true,
          tipo: true,
          nombre: true,
          nombreArchivo: true,
          mimeType: true,
          tamanoBytes: true,
          version: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      ltvAlertaPct: config ? config.ltvAlertaPct.toFixed(2) : null,
      ltvTopePct: config ? config.ltvTopePct.toFixed(2) : null,
      operaciones: operaciones.map((op) => ({
        id: op.id,
        nombre: op.nombre,
        tipo: op.tipo,
        estado: op.estado,
        moneda: op.moneda,
        monto: op.monto.toFixed(2),
        plazoMeses: op.plazoMeses,
        tasaAnual: op.tasaAnual ? op.tasaAnual.toFixed(2) : null,
        tirProyecto: op.tirProyecto ? op.tirProyecto.toFixed(2) : null,
        ltv: op.ltv ? op.ltv.toFixed(2) : null,
        garantiaResumen: op.garantiaResumen,
        originadorRazonSocial: op.originador?.razonSocial ?? null,
        garantias: op.garantias.map((g) => ({
          id: g.id,
          tipo: g.tipo,
          titulo: g.titulo,
          detalle: g.detalle,
          moneda: g.moneda,
          valorDeclarado: g.valorDeclarado ? g.valorDeclarado.toFixed(2) : null,
          tasacionVigente: g.tasacionVigente ? g.tasacionVigente.toFixed(2) : null,
          fechaTasacion: g.fechaTasacion,
          estado: g.estado,
          computaEnLtv: g.computaEnLtv,
        })),
        cuotasProyecto: op.cuotasProyecto.map((c) => ({
          numero: c.numero,
          fechaVencimiento: c.fechaVencimiento,
          capital: c.capital.toFixed(2),
          interes: c.interes.toFixed(2),
          moneda: c.moneda,
          estado: c.estado,
          pagadoEn: c.pagadoEn,
        })),
      })),
      documentos: documentos.map((doc) => ({
        id: doc.id,
        codigoDocumento: doc.codigoDocumento,
        tipo: doc.tipo,
        nombre: doc.nombre,
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        tamanoBytes: doc.tamanoBytes,
        version: doc.version,
        createdAtIso: doc.createdAt.toISOString(),
      })),
    };
  }

  async obtenerDocumentoParaCatalogo(
    documentoId: string,
  ): Promise<DocumentoCatalogoArchivoInterno | null> {
    const doc = await prisma.documento.findUnique({
      where: { id: documentoId },
      select: {
        id: true,
        fondoId: true,
        codigoDocumento: true,
        nombre: true,
        nombreArchivo: true,
        mimeType: true,
        tamanoBytes: true,
        version: true,
        ruta: true,
        hashSha256: true,
        esActual: true,
        visibleParaInversionistas: true,
        fondo: {
          select: {
            codigo: true,
            fichaPublica: {
              select: {
                publicado: true,
              },
            },
          },
        },
      },
    });
    if (!doc) {
      return null;
    }

    return {
      id: doc.id,
      fondoId: doc.fondoId,
      fondoCodigo: doc.fondo.codigo,
      codigoDocumento: doc.codigoDocumento,
      nombre: doc.nombre,
      nombreArchivo: doc.nombreArchivo,
      mimeType: doc.mimeType,
      tamanoBytes: doc.tamanoBytes,
      version: doc.version,
      ruta: doc.ruta,
      hashSha256: doc.hashSha256,
      esActual: doc.esActual,
      visibleParaInversionistas: doc.visibleParaInversionistas,
      fichaPublicada: Boolean(doc.fondo.fichaPublica?.publicado),
    };
  }

  async obtenerFondoParaEdicion(fondoId: string): Promise<FondoParaEdicionInterno | null> {
    const fondo = await prisma.fondo.findUnique({
      where: { id: fondoId },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        moneda: true,
        plazoMeses: true,
        tasaObjetivo: true,
        fichaPublica: true,
      },
    });
    return fondo ? mapearFondoParaEdicion(fondo) : null;
  }

  async guardarFichaPublicaConAuditoria(
    data: GuardarFichaPersistidaInput,
    auditoria: Omit<RegistroAuditoriaCatalogo, "entityId">,
  ): Promise<FondoParaEdicionInterno> {
    return prisma.$transaction(async (tx) => {
      const preguntasJson = JSON.parse(
        JSON.stringify(data.preguntasFrecuentes),
      ) as Prisma.InputJsonValue;

      const ficha = await tx.fichaPublicaFondo.upsert({
        where: { fondoId: data.fondoId },
        create: {
          fondoId: data.fondoId,
          publicado: data.publicado,
          resumenCorto: data.resumenCorto,
          tesis: data.tesis,
          estructura: data.estructura,
          preguntasFrecuentesJson: preguntasJson,
          montoMinimo: new Prisma.Decimal(data.montoMinimo),
          moneda: data.moneda,
          rentabilidadObjetivoPct: new Prisma.Decimal(data.rentabilidadObjetivoPct),
          plazoMeses: data.plazoMeses,
          trackRecordResumen: data.trackRecordResumen,
          frecuenciaPagos: data.frecuenciaPagos,
          publicadoEn: data.publicadoEn,
          actualizadoPorId: data.actualizadoPorId,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
        },
        update: {
          publicado: data.publicado,
          resumenCorto: data.resumenCorto,
          tesis: data.tesis,
          estructura: data.estructura,
          preguntasFrecuentesJson: preguntasJson,
          montoMinimo: new Prisma.Decimal(data.montoMinimo),
          moneda: data.moneda,
          rentabilidadObjetivoPct: new Prisma.Decimal(data.rentabilidadObjetivoPct),
          plazoMeses: data.plazoMeses,
          trackRecordResumen: data.trackRecordResumen,
          frecuenciaPagos: data.frecuenciaPagos,
          publicadoEn: data.publicadoEn,
          actualizadoPorId: data.actualizadoPorId,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: ficha.id,
          metadata: convertirMetadataJson(auditoria.metadata),
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      const fondoActualizado = await tx.fondo.findUniqueOrThrow({
        where: { id: data.fondoId },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
          plazoMeses: true,
          tasaObjetivo: true,
          fichaPublica: true,
        },
      });

      return mapearFondoParaEdicion(fondoActualizado);
    });
  }

  async registrarAuditoria(auditoria: RegistroAuditoriaCatalogo): Promise<void> {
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
