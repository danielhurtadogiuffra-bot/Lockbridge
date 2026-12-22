import { Prisma } from "@prisma/client";
import { ErrorFormalizacion, calcularProgresoFormalizacion } from "../../lib/formalizacion";
import { prisma } from "../auth/prisma";
import type {
  CuentaBancariaFondoDTO,
  DesembolsoRegistro,
  DocumentoFormalizacionRegistro,
  FondoFormalizacionDTO,
  ItemFormalizacionRegistro,
  ItemParaInicializar,
  OperacionFormalizacionRegistro,
  RegistroAuditoriaFormalizacion,
  RepositorioFormalizacion,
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
  auditoria: RegistroAuditoriaFormalizacion,
): Promise<void> {
  await tx.auditLog.create({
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

const SELECT_DOCUMENTO = {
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
    visibleParaInversionistas: true,
    createdAt: true,
  },
} as const;

const SELECT_CUENTA = {
  select: {
    id: true,
    fondoId: true,
    banco: true,
    moneda: true,
    numeroEnmascarado: true,
  },
} as const;

const INCLUDE_OPERACION = {
  fondo: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      moneda: true,
    },
  },
  originador: {
    select: { razonSocial: true },
  },
  itemsFormalizacion: {
    orderBy: [{ orden: "asc" as const }, { createdAt: "asc" as const }],
    include: {
      documento: SELECT_DOCUMENTO,
    },
  },
  expedienteFormalizacion: true,
  desembolso: {
    include: {
      cuentaFondo: SELECT_CUENTA,
    },
  },
  actasComite: {
    where: { esVigente: true },
    orderBy: { emitidaEn: "desc" as const },
    take: 1,
    select: {
      id: true,
      codigoActa: true,
      resultado: true,
      condiciones: true,
      emitidaEn: true,
    },
  },
} satisfies Prisma.OperacionInclude;

type OperacionPayload = Prisma.OperacionGetPayload<{ include: typeof INCLUDE_OPERACION }>;
type ItemPayload = Prisma.ItemFormalizacionGetPayload<{
  include: { documento: typeof SELECT_DOCUMENTO };
}>;

function mapearItem(item: ItemPayload): ItemFormalizacionRegistro {
  return {
    id: item.id,
    operacionId: item.operacionId,
    orden: item.orden,
    nombre: item.nombre,
    firmantes: item.firmantes,
    via: item.via,
    esOpcional: item.esOpcional,
    estado: item.estado,
    documentoId: item.documentoId,
    notas: item.notas,
    actualizadoPorId: item.actualizadoPorId,
    actualizadoPorCorreo: item.actualizadoPorCorreo,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    documento: item.documento,
  };
}

function mapearOperacion(op: OperacionPayload): OperacionFormalizacionRegistro {
  const acta = op.actasComite[0] ?? null;
  return {
    id: op.id,
    fondoId: op.fondoId,
    fondo: op.fondo,
    nombre: op.nombre,
    tipo: op.tipo,
    monto: op.monto,
    moneda: op.moneda,
    estado: op.estado,
    etapa: op.etapa,
    proximaAccion: op.proximaAccion,
    originadorNombre: op.originador?.razonSocial ?? null,
    itemsFormalizacion: op.itemsFormalizacion.map(mapearItem),
    expedienteFormalizacion: op.expedienteFormalizacion,
    desembolso: op.desembolso
      ? {
          id: op.desembolso.id,
          operacionId: op.desembolso.operacionId,
          cuentaFondoId: op.desembolso.cuentaFondoId,
          fecha: op.desembolso.fecha,
          monto: op.desembolso.monto,
          moneda: op.desembolso.moneda,
          referenciaBancaria: op.desembolso.referenciaBancaria,
          notas: op.desembolso.notas,
          registradoPorId: op.desembolso.registradoPorId,
          registradoPorCorreo: op.desembolso.registradoPorCorreo,
          createdAt: op.desembolso.createdAt,
          cuentaFondo: op.desembolso.cuentaFondo,
        }
      : null,
    actaVigente: acta,
  };
}

const PRIORIDAD_ETAPA: Record<string, number> = {
  FORMALIZACION: 0,
  DESEMBOLSADO: 1,
  COMITE: 2,
  EVALUACION: 3,
  INFORMACION: 4,
  PROSPECTO: 5,
};

export class RepositorioFormalizacionPrisma implements RepositorioFormalizacion {
  async listarFondos(fondosIds?: readonly string[]): Promise<FondoFormalizacionDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    const fondos = await prisma.fondo.findMany({
      where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
      orderBy: { codigo: "asc" },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        moneda: true,
        estado: true,
        operaciones: {
          select: {
            etapa: true,
            desembolso: { select: { id: true } },
          },
        },
      },
    });
    return fondos.map((fondo) => ({
      id: fondo.id,
      codigo: fondo.codigo,
      nombre: fondo.nombre,
      moneda: fondo.moneda,
      estado: fondo.estado,
      totalOperaciones: fondo.operaciones.length,
      enFormalizacion: fondo.operaciones.filter((op) => op.etapa === "FORMALIZACION").length,
      desembolsadas: fondo.operaciones.filter(
        (op) => op.etapa === "DESEMBOLSADO" || op.desembolso !== null,
      ).length,
    }));
  }

  async listarOperacionesPorFondo(fondoId: string): Promise<OperacionFormalizacionRegistro[]> {
    const operaciones = await prisma.operacion.findMany({
      where: { fondoId },
      include: INCLUDE_OPERACION,
      orderBy: { updatedAt: "desc" },
    });
    return operaciones
      .map(mapearOperacion)
      .sort((a, b) => (PRIORIDAD_ETAPA[a.etapa] ?? 9) - (PRIORIDAD_ETAPA[b.etapa] ?? 9));
  }

  async obtenerOperacionPorId(operacionId: string): Promise<OperacionFormalizacionRegistro | null> {
    const operacion = await prisma.operacion.findUnique({
      where: { id: operacionId },
      include: INCLUDE_OPERACION,
    });
    return operacion ? mapearOperacion(operacion) : null;
  }

  async obtenerItemConOperacion(itemId: string): Promise<{
    item: ItemFormalizacionRegistro;
    operacion: OperacionFormalizacionRegistro;
  } | null> {
    const item = await prisma.itemFormalizacion.findUnique({
      where: { id: itemId },
      include: {
        documento: SELECT_DOCUMENTO,
        operacion: { include: INCLUDE_OPERACION },
      },
    });
    if (!item) {
      return null;
    }
    return {
      item: mapearItem(item),
      operacion: mapearOperacion(item.operacion),
    };
  }

  async inicializarChecklistSiVacio(
    operacionId: string,
    items: readonly ItemParaInicializar[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    await prisma.$transaction(async (tx) => {
      const count = await tx.itemFormalizacion.count({ where: { operacionId } });
      if (count > 0) {
        return;
      }
      await tx.itemFormalizacion.createMany({
        data: items.map((item) => ({
          operacionId,
          orden: item.orden,
          nombre: item.nombre,
          firmantes: item.firmantes,
          via: item.via,
          esOpcional: item.esOpcional,
          estado: item.estado,
        })),
      });
    });
  }

  async reemplazarChecklistSiSinAvance(
    operacionId: string,
    items: readonly ItemParaInicializar[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    await prisma.$transaction(async (tx) => {
      const existentes = await tx.itemFormalizacion.findMany({
        where: { operacionId },
        select: { estado: true, documentoId: true },
      });
      const tieneAvance = existentes.some(
        (item) =>
          item.estado === "FIRMADO" || item.estado === "EN_FIRMA" || item.documentoId !== null,
      );
      if (tieneAvance) {
        return;
      }
      await tx.itemFormalizacion.deleteMany({ where: { operacionId } });
      await tx.itemFormalizacion.createMany({
        data: items.map((item) => ({
          operacionId,
          orden: item.orden,
          nombre: item.nombre,
          firmantes: item.firmantes,
          via: item.via,
          esOpcional: item.esOpcional,
          estado: item.estado,
        })),
      });
    });
  }

  async actualizarItem(
    params: {
      itemId: string;
      estado: ItemFormalizacionRegistro["estado"];
      via: ItemFormalizacionRegistro["via"];
      firmantes: string;
      notas: string | null;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.itemFormalizacion.update({
        where: { id: params.itemId },
        data: {
          estado: params.estado,
          via: params.via,
          firmantes: params.firmantes,
          notas: params.notas,
          actualizadoPorId: params.actualizadoPorId,
          actualizadoPorCorreo: params.actualizadoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria);
    });
  }

  async adjuntarDocumentoItem(
    params: {
      itemId: string;
      fondoId: string;
      codigoDocumento: string;
      nombreDocumento: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      subidoPorId: string;
      subidoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<DocumentoFormalizacionRegistro> {
    return prisma.$transaction(async (tx) => {
      const ultimaVersion = await tx.documento.aggregate({
        where: {
          fondoId: params.fondoId,
          codigoDocumento: params.codigoDocumento,
        },
        _max: { version: true },
      });
      const version = (ultimaVersion._max.version ?? 0) + 1;

      await tx.documento.updateMany({
        where: {
          fondoId: params.fondoId,
          codigoDocumento: params.codigoDocumento,
          esActual: true,
        },
        data: { esActual: false },
      });

      const documento = await tx.documento.create({
        data: {
          fondoId: params.fondoId,
          codigoDocumento: params.codigoDocumento,
          tipo: "CONTRATO",
          nombre: params.nombreDocumento,
          nombreArchivo: params.nombreArchivo,
          mimeType: params.mimeType,
          tamanoBytes: params.tamanoBytes,
          version,
          esActual: true,
          ruta: params.ruta,
          hashSha256: params.hashSha256,
          visibleParaInversionistas: false,
          subidoPorId: params.subidoPorId,
          subidoPorCorreo: params.subidoPorCorreo,
        },
        ...SELECT_DOCUMENTO,
      });

      await tx.itemFormalizacion.update({
        where: { id: params.itemId },
        data: {
          documentoId: documento.id,
          actualizadoPorId: params.subidoPorId,
          actualizadoPorCorreo: params.subidoPorCorreo,
        },
      });

      await escribirAuditoriaTx(tx, {
        ...auditoria,
        metadata: {
          ...(auditoria.metadata ?? {}),
          documentoId: documento.id,
          version: documento.version,
        },
      });

      return documento;
    });
  }

  async obtenerDocumentoFormalizacion(documentoId: string): Promise<{
    documento: DocumentoFormalizacionRegistro;
    operacionId: string;
  } | null> {
    const item = await prisma.itemFormalizacion.findFirst({
      where: { documentoId },
      include: { documento: SELECT_DOCUMENTO },
    });
    if (!item?.documento) {
      return null;
    }
    return {
      documento: item.documento,
      operacionId: item.operacionId,
    };
  }

  async listarCuentasPorFondo(fondoId: string): Promise<CuentaBancariaFondoDTO[]> {
    return prisma.cuentaBancariaFondo.findMany({
      where: { fondoId },
      orderBy: [{ moneda: "asc" }, { banco: "asc" }],
      ...SELECT_CUENTA,
    });
  }

  async obtenerCuentaFondoPorId(cuentaId: string): Promise<CuentaBancariaFondoDTO | null> {
    return prisma.cuentaBancariaFondo.findUnique({
      where: { id: cuentaId },
      ...SELECT_CUENTA,
    });
  }

  async guardarCitaNotaria(
    params: {
      operacionId: string;
      notariaNombre: string;
      citaNotariaFecha: Date;
      citaNotariaFirmantes: string;
      citaNotariaNotas: string | null;
      actualizadoPorId: string;
      actualizadoPorCorreo: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.expedienteFormalizacion.upsert({
        where: { operacionId: params.operacionId },
        create: {
          operacionId: params.operacionId,
          notariaNombre: params.notariaNombre,
          citaNotariaFecha: params.citaNotariaFecha,
          citaNotariaFirmantes: params.citaNotariaFirmantes,
          citaNotariaNotas: params.citaNotariaNotas,
          actualizadoPorId: params.actualizadoPorId,
          actualizadoPorCorreo: params.actualizadoPorCorreo,
        },
        update: {
          notariaNombre: params.notariaNombre,
          citaNotariaFecha: params.citaNotariaFecha,
          citaNotariaFirmantes: params.citaNotariaFirmantes,
          citaNotariaNotas: params.citaNotariaNotas,
          actualizadoPorId: params.actualizadoPorId,
          actualizadoPorCorreo: params.actualizadoPorCorreo,
        },
      });
      await escribirAuditoriaTx(tx, auditoria);
    });
  }

  async registrarDesembolso(
    params: {
      operacionId: string;
      fondoId: string;
      cuentaFondoId: string;
      fecha: Date;
      monto: Prisma.Decimal;
      moneda: DesembolsoRegistro["moneda"];
      referenciaBancaria: string | null;
      notas: string | null;
      registradoPorId: string;
      registradoPorCorreo: string;
      ahora: Date;
      proximaAccion: string;
    },
    auditoria: RegistroAuditoriaFormalizacion,
  ): Promise<DesembolsoRegistro> {
    return prisma.$transaction(async (tx) => {
      const previo = await tx.desembolso.findUnique({
        where: { operacionId: params.operacionId },
        select: { id: true },
      });
      if (previo) {
        throw new ErrorFormalizacion(
          "Esta operación ya cuenta con un desembolso registrado.",
          "DESEMBOLSO_DUPLICADO",
          409,
        );
      }

      const items = await tx.itemFormalizacion.findMany({
        where: { operacionId: params.operacionId },
        select: { nombre: true, estado: true, esOpcional: true },
      });
      const progreso = calcularProgresoFormalizacion(items);
      if (!progreso.todosCompletos) {
        throw new ErrorFormalizacion(
          "Desembolso habilitado cuando todo esté firmado. Aún faltan ítems obligatorios por completar.",
          "CHECKLIST_INCOMPLETO",
          409,
        );
      }

      const cuenta = await tx.cuentaBancariaFondo.findUnique({
        where: { id: params.cuentaFondoId },
        ...SELECT_CUENTA,
      });
      if (!cuenta || cuenta.fondoId !== params.fondoId) {
        throw new ErrorFormalizacion(
          "La cuenta bancaria seleccionada no pertenece al fondo de esta operación.",
          "CUENTA_OTRO_FONDO",
          400,
        );
      }
      if (cuenta.moneda !== params.moneda) {
        throw new ErrorFormalizacion(
          "La moneda de la cuenta bancaria no coincide con la moneda del desembolso.",
          "MONEDA_CUENTA_DISTINTA",
          400,
        );
      }

      const desembolso = await tx.desembolso.create({
        data: {
          operacionId: params.operacionId,
          cuentaFondoId: params.cuentaFondoId,
          fecha: params.fecha,
          monto: params.monto,
          moneda: params.moneda,
          referenciaBancaria: params.referenciaBancaria,
          notas: params.notas,
          registradoPorId: params.registradoPorId,
          registradoPorCorreo: params.registradoPorCorreo,
        },
        include: {
          cuentaFondo: SELECT_CUENTA,
        },
      });

      await tx.operacion.update({
        where: { id: params.operacionId },
        data: {
          etapa: "DESEMBOLSADO",
          estado: "VIGENTE",
          etapaDesde: params.ahora,
          proximaAccion: params.proximaAccion,
        },
      });

      await escribirAuditoriaTx(tx, {
        ...auditoria,
        metadata: {
          ...(auditoria.metadata ?? {}),
          desembolsoId: desembolso.id,
        },
      });

      return desembolso;
    });
  }

  async registrarAuditoria(auditoria: RegistroAuditoriaFormalizacion): Promise<void> {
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
