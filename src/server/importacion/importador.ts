import { Prisma, type PrismaClient } from "@prisma/client";
import { type UsuarioAcceso, puede } from "../../lib/acceso";
import { leerTrackerExcel } from "./lector";
import { ETIQUETA_CAMPO } from "./mapeo";
import {
  ErrorImportacion,
  type AporteRegistro,
  type ConteosImportacion,
  type FondoReferencia,
  type ParticipeRegistro,
  type RepositorioImportacion,
  type ResultadoImportacionDTO,
  type ResultadoLecturaExcel,
  type SuscripcionRegistro,
  type TxImportacion,
  type ValorCuotaRegistro,
  type VistaPreviaImportacionDTO,
} from "./types";
import { serializarVistaPrevia, validarFilasImportacion } from "./validador";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const ACCION_AUDITORIA = "IMPORTACION_TRACKER_CUOTAS" as const;
const ENTIDAD_AUDITORIA = "ImportacionExcel" as const;

export interface DependenciasImportacion {
  repositorio?: RepositorioImportacion;
  ahora?: () => Date;
}

export interface ParametrosImportacion {
  usuario: UsuarioAcceso | null | undefined;
  buffer: Buffer | ArrayBuffer | Uint8Array;
  nombreArchivo: string;
  ipAddress?: string | null;
}

function rangoDiaUtc(fecha: Date): { inicio: Date; finExclusivo: Date } {
  const inicio = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), 0, 0, 0, 0),
  );
  const finExclusivo = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio, finExclusivo };
}

function fechaUtcDia(fecha: Date): Date {
  return new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), 0, 0, 0, 0),
  );
}

function mismaFechaUtc(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function validarAccesoPortal(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario || !puede(usuario, "portal:backoffice")) {
    throw new ErrorImportacion(
      "PERMISO_DENEGADO",
      403,
      "Solo usuarios con rol Backoffice o Administración y segundo factor activo pueden importar el tracker de cuotas.",
    );
  }
  return usuario;
}

function validarAccesoAFondos(
  usuario: UsuarioAcceso,
  lectura: ResultadoLecturaExcel,
  fondos: readonly FondoReferencia[],
): void {
  const fondosPorCodigo = new Map<string, FondoReferencia>(
    fondos.map((fondo) => [fondo.codigo.trim().toUpperCase(), fondo]),
  );

  const fondosVerificados = new Set<string>();
  for (const fila of lectura.filas) {
    const crudo = fila.valores.codigoFondo;
    if (crudo === null || crudo === undefined) {
      continue;
    }
    const codigo = String(crudo).trim().toUpperCase();
    if (!codigo) {
      continue;
    }
    const fondo = fondosPorCodigo.get(codigo);
    if (!fondo || fondosVerificados.has(fondo.id)) {
      continue;
    }
    fondosVerificados.add(fondo.id);
    if (!puede(usuario, "fondo:administrar", fondo.id)) {
      throw new ErrorImportacion(
        "PERMISO_DENEGADO",
        403,
        `No tienes permiso para administrar el fondo ${fondo.codigo}.`,
      );
    }
  }
}

export function crearRepositorioPrisma(prismaClient: PrismaClient): RepositorioImportacion {
  return {
    async listarFondos(): Promise<FondoReferencia[]> {
      const fondos = await prismaClient.fondo.findMany({
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
        },
        orderBy: { codigo: "asc" },
      });
      return fondos;
    },

    async ejecutarEnTransaccion<T>(fn: (tx: TxImportacion) => Promise<T>): Promise<T> {
      return prismaClient.$transaction(async (prismaTx) => {
        const tx: TxImportacion = {
          async buscarParticipePorCorreo(correo): Promise<ParticipeRegistro | null> {
            return prismaTx.participe.findUnique({
              where: { correo },
              select: {
                id: true,
                correo: true,
                nombre: true,
                tipoPersona: true,
                documentoEnmascarado: true,
              },
            });
          },
          async crearParticipe(datos): Promise<ParticipeRegistro> {
            return prismaTx.participe.create({
              data: datos,
              select: {
                id: true,
                correo: true,
                nombre: true,
                tipoPersona: true,
                documentoEnmascarado: true,
              },
            });
          },
          async actualizarParticipe(id, datos): Promise<ParticipeRegistro> {
            return prismaTx.participe.update({
              where: { id },
              data: datos,
              select: {
                id: true,
                correo: true,
                nombre: true,
                tipoPersona: true,
                documentoEnmascarado: true,
              },
            });
          },

          async buscarValorCuota(fondoId, fecha): Promise<ValorCuotaRegistro | null> {
            return prismaTx.valorCuota.findUnique({
              where: {
                fondoId_fecha: {
                  fondoId,
                  fecha: fechaUtcDia(fecha),
                },
              },
              select: {
                id: true,
                fondoId: true,
                fecha: true,
                moneda: true,
                valor: true,
              },
            });
          },
          async crearValorCuota(datos): Promise<ValorCuotaRegistro> {
            return prismaTx.valorCuota.create({
              data: {
                ...datos,
                fecha: fechaUtcDia(datos.fecha),
              },
              select: {
                id: true,
                fondoId: true,
                fecha: true,
                moneda: true,
                valor: true,
              },
            });
          },
          async actualizarValorCuota(id, datos): Promise<ValorCuotaRegistro> {
            return prismaTx.valorCuota.update({
              where: { id },
              data: datos,
              select: {
                id: true,
                fondoId: true,
                fecha: true,
                moneda: true,
                valor: true,
              },
            });
          },

          async buscarSuscripcion(participeId, fondoId): Promise<SuscripcionRegistro | null> {
            return prismaTx.suscripcion.findFirst({
              where: { participeId, fondoId },
              orderBy: { fecha: "asc" },
              select: {
                id: true,
                participeId: true,
                fondoId: true,
                fecha: true,
                moneda: true,
                montoComprometido: true,
                cuotas: true,
              },
            });
          },
          async crearSuscripcion(datos): Promise<SuscripcionRegistro> {
            return prismaTx.suscripcion.create({
              data: {
                ...datos,
                fecha: fechaUtcDia(datos.fecha),
              },
              select: {
                id: true,
                participeId: true,
                fondoId: true,
                fecha: true,
                moneda: true,
                montoComprometido: true,
                cuotas: true,
              },
            });
          },
          async actualizarSuscripcion(id, datos): Promise<SuscripcionRegistro> {
            return prismaTx.suscripcion.update({
              where: { id },
              data: {
                ...datos,
                fecha: fechaUtcDia(datos.fecha),
              },
              select: {
                id: true,
                participeId: true,
                fondoId: true,
                fecha: true,
                moneda: true,
                montoComprometido: true,
                cuotas: true,
              },
            });
          },

          async buscarAporte(suscripcionId, fecha): Promise<AporteRegistro | null> {
            const { inicio, finExclusivo } = rangoDiaUtc(fecha);
            return prismaTx.aporte.findFirst({
              where: {
                suscripcionId,
                fecha: {
                  gte: inicio,
                  lt: finExclusivo,
                },
              },
              select: {
                id: true,
                suscripcionId: true,
                fecha: true,
                moneda: true,
                monto: true,
                cuotasEmitidas: true,
                valorCuotaUsado: true,
              },
            });
          },
          async crearAporte(datos): Promise<AporteRegistro> {
            return prismaTx.aporte.create({
              data: {
                ...datos,
                fecha: fechaUtcDia(datos.fecha),
              },
              select: {
                id: true,
                suscripcionId: true,
                fecha: true,
                moneda: true,
                monto: true,
                cuotasEmitidas: true,
                valorCuotaUsado: true,
              },
            });
          },
          async listarAportesDeSuscripcion(suscripcionId): Promise<AporteRegistro[]> {
            return prismaTx.aporte.findMany({
              where: { suscripcionId },
              orderBy: { fecha: "asc" },
              select: {
                id: true,
                suscripcionId: true,
                fecha: true,
                moneda: true,
                monto: true,
                cuotasEmitidas: true,
                valorCuotaUsado: true,
              },
            });
          },

          async registrarAuditoria(datos): Promise<void> {
            await prismaTx.auditLog.create({
              data: {
                actorId: datos.actorId,
                actorEmail: datos.actorEmail,
                action: datos.action,
                entityType: datos.entityType,
                entityId: datos.entityId,
                ipAddress: datos.ipAddress,
                metadata: {
                  nombreArchivo: datos.metadata.nombreArchivo,
                  nombreHoja: datos.metadata.nombreHoja,
                  fondosProcesados: [...datos.metadata.fondosProcesados],
                  conteos: { ...datos.metadata.conteos },
                },
              },
            });
          },
        };

        return fn(tx);
      });
    },
  };
}

async function obtenerRepositorio(deps?: DependenciasImportacion): Promise<RepositorioImportacion> {
  if (deps?.repositorio) {
    return deps.repositorio;
  }
  const { prisma } = await import("../fondos/prisma");
  return crearRepositorioPrisma(prisma);
}

/**
 * Lee y valida un archivo `.xlsx` sin escribir en base de datos, verificando permisos de portal
 * y de administración sobre los fondos referenciados.
 */
export async function previsualizarImportacion(
  params: ParametrosImportacion,
  deps?: DependenciasImportacion,
): Promise<VistaPreviaImportacionDTO> {
  const usuario = validarAccesoPortal(params.usuario);
  const lectura = await leerTrackerExcel(params.buffer);
  const repositorio = await obtenerRepositorio(deps);
  const fondos = await repositorio.listarFondos();

  validarAccesoAFondos(usuario, lectura, fondos);

  const validacion = validarFilasImportacion(lectura, fondos);
  return serializarVistaPrevia(params.nombreArchivo, lectura, validacion);
}

/**
 * Importa el tracker de cuotas en una sola transacción todo-o-nada, de forma idempotente
 * por clave natural (`partícipe + fondo + fecha`), dejando registro en `AuditLog`.
 */
export async function confirmarImportacion(
  params: ParametrosImportacion,
  deps?: DependenciasImportacion,
): Promise<ResultadoImportacionDTO> {
  const usuario = validarAccesoPortal(params.usuario);
  const lectura = await leerTrackerExcel(params.buffer);
  const repositorio = await obtenerRepositorio(deps);
  const fondos = await repositorio.listarFondos();

  validarAccesoAFondos(usuario, lectura, fondos);

  const validacion = validarFilasImportacion(lectura, fondos);
  const vistaPrevia = serializarVistaPrevia(params.nombreArchivo, lectura, validacion);

  if (lectura.columnasFaltantes.length > 0) {
    const nombres = lectura.columnasFaltantes.map((campo) => ETIQUETA_CAMPO[campo]).join(", ");
    throw new ErrorImportacion(
      "ARCHIVO_INVALIDO",
      400,
      `Faltan columnas requeridas en el archivo: ${nombres}.`,
      vistaPrevia,
    );
  }

  if (validacion.filasConError.length > 0) {
    throw new ErrorImportacion(
      "VALIDACION_FALLIDA",
      422,
      `La importación se canceló porque existen ${validacion.filasConError.length} fila(s) con error. No se guardó ningún registro.`,
      vistaPrevia,
    );
  }

  if (validacion.filasValidas.length === 0) {
    throw new ErrorImportacion(
      "ARCHIVO_VACIO",
      400,
      "El archivo no contiene filas válidas para importar.",
      vistaPrevia,
    );
  }

  const filasOrdenadas = [...validacion.filasValidas].sort((a, b) => {
    const cmpFecha = a.fechaIso.localeCompare(b.fechaIso);
    if (cmpFecha !== 0) return cmpFecha;
    const cmpFondo = a.codigoFondo.localeCompare(b.codigoFondo);
    if (cmpFondo !== 0) return cmpFondo;
    return a.correoParticipe.localeCompare(b.correoParticipe);
  });

  const ahora = deps?.ahora ?? (() => new Date());
  const fondosProcesados = validacion.resumen.fondosInvolucrados;

  const conteos = await repositorio.ejecutarEnTransaccion(async (tx) => {
    const resultado: ConteosImportacion = {
      filasProcesadas: filasOrdenadas.length,
      participesCreados: 0,
      participesActualizados: 0,
      valoresCuotaCreados: 0,
      valoresCuotaActualizados: 0,
      suscripcionesCreadas: 0,
      suscripcionesActualizadas: 0,
      aportesCreados: 0,
      aportesOmitidos: 0,
    };

    const participesProcesados = new Map<string, ParticipeRegistro>();
    const valoresCuotaProcesados = new Set<string>();
    const suscripcionesCreadasEnLote = new Set<string>();
    const suscripcionesParaRecalcular = new Map<string, SuscripcionRegistro>();

    for (const fila of filasOrdenadas) {
      let participe = participesProcesados.get(fila.correoParticipe);
      if (!participe) {
        const existente = await tx.buscarParticipePorCorreo(fila.correoParticipe);
        if (!existente) {
          participe = await tx.crearParticipe({
            correo: fila.correoParticipe,
            nombre: fila.nombreParticipe,
            tipoPersona: fila.tipoPersona,
            documentoEnmascarado: fila.documentoEnmascarado,
          });
          resultado.participesCreados += 1;
        } else if (
          existente.nombre !== fila.nombreParticipe ||
          existente.tipoPersona !== fila.tipoPersona ||
          existente.documentoEnmascarado !== fila.documentoEnmascarado
        ) {
          participe = await tx.actualizarParticipe(existente.id, {
            nombre: fila.nombreParticipe,
            tipoPersona: fila.tipoPersona,
            documentoEnmascarado: fila.documentoEnmascarado,
          });
          resultado.participesActualizados += 1;
        } else {
          participe = existente;
        }
        participesProcesados.set(fila.correoParticipe, participe);
      }

      const claveVc = `${fila.fondoId}|${fila.fechaIso}`;
      if (!valoresCuotaProcesados.has(claveVc)) {
        const vcExistente = await tx.buscarValorCuota(fila.fondoId, fila.fecha);
        if (!vcExistente) {
          await tx.crearValorCuota({
            fondoId: fila.fondoId,
            fecha: fila.fecha,
            moneda: fila.moneda,
            valor: fila.valorCuota,
          });
          resultado.valoresCuotaCreados += 1;
        } else if (!vcExistente.valor.eq(fila.valorCuota) || vcExistente.moneda !== fila.moneda) {
          await tx.actualizarValorCuota(vcExistente.id, {
            moneda: fila.moneda,
            valor: fila.valorCuota,
          });
          resultado.valoresCuotaActualizados += 1;
        }
        valoresCuotaProcesados.add(claveVc);
      }

      let suscripcion = await tx.buscarSuscripcion(participe.id, fila.fondoId);
      if (!suscripcion) {
        suscripcion = await tx.crearSuscripcion({
          participeId: participe.id,
          fondoId: fila.fondoId,
          fecha: fila.fecha,
          moneda: fila.moneda,
          montoComprometido: fila.montoAporte,
          cuotas: fila.cuotasEmitidas,
        });
        suscripcionesCreadasEnLote.add(suscripcion.id);
        resultado.suscripcionesCreadas += 1;
      }

      const aporteExistente = await tx.buscarAporte(suscripcion.id, fila.fecha);
      if (aporteExistente) {
        resultado.aportesOmitidos += 1;
      } else {
        await tx.crearAporte({
          suscripcionId: suscripcion.id,
          fecha: fila.fecha,
          moneda: fila.moneda,
          monto: fila.montoAporte,
          cuotasEmitidas: fila.cuotasEmitidas,
          valorCuotaUsado: fila.valorCuota,
        });
        resultado.aportesCreados += 1;
      }

      suscripcionesParaRecalcular.set(suscripcion.id, suscripcion);
    }

    for (const [suscripcionId, suscripcionActual] of suscripcionesParaRecalcular.entries()) {
      const aportes = await tx.listarAportesDeSuscripcion(suscripcionId);
      if (aportes.length === 0) {
        continue;
      }

      const montoTotal = aportes
        .reduce((acc, aporte) => acc.add(aporte.monto), CERO)
        .toDecimalPlaces(2, MODO_REDONDEO);
      const cuotasTotal = aportes
        .reduce((acc, aporte) => acc.add(aporte.cuotasEmitidas), CERO)
        .toDecimalPlaces(8, MODO_REDONDEO);
      const fechaMinima = aportes.reduce(
        (min, aporte) => (aporte.fecha.getTime() < min.getTime() ? aporte.fecha : min),
        suscripcionActual.fecha,
      );

      const cambioTotales =
        !suscripcionActual.montoComprometido.eq(montoTotal) ||
        !suscripcionActual.cuotas.eq(cuotasTotal) ||
        !mismaFechaUtc(suscripcionActual.fecha, fechaMinima);

      if (cambioTotales) {
        await tx.actualizarSuscripcion(suscripcionId, {
          fecha: fechaMinima,
          moneda: suscripcionActual.moneda,
          montoComprometido: montoTotal,
          cuotas: cuotasTotal,
        });
        if (!suscripcionesCreadasEnLote.has(suscripcionId)) {
          resultado.suscripcionesActualizadas += 1;
        }
      }
    }

    await tx.registrarAuditoria({
      actorId: usuario.id,
      actorEmail: usuario.email ?? null,
      action: ACCION_AUDITORIA,
      entityType: ENTIDAD_AUDITORIA,
      entityId: null,
      ipAddress: params.ipAddress ?? null,
      metadata: {
        nombreArchivo: params.nombreArchivo,
        nombreHoja: lectura.nombreHoja,
        fondosProcesados,
        conteos: resultado,
      },
    });

    return resultado;
  });

  return {
    nombreArchivo: params.nombreArchivo,
    nombreHoja: lectura.nombreHoja,
    conteos,
    fondosProcesados,
    accionAuditoria: ACCION_AUDITORIA,
    fechaProceso: ahora().toISOString(),
  };
}
