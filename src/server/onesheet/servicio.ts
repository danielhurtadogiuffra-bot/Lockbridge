import { Prisma, type PrismaClient } from "@prisma/client";
import type { UsuarioAcceso } from "../../lib/acceso";
import {
  calcularAportado,
  calcularCapitalDevuelto,
  calcularUtilidadCobrada,
  valorActualSuscripcion,
  type Decimal,
  type EstadoAbonoCodigo,
  type EstadoFondoCodigo,
  type EstadoOperacionCodigo,
  type MonedaCodigo,
  type TipoAbonoCodigo,
  type TipoOperacionCodigo,
  type TipoRentaCodigo,
} from "../../lib/fondos";
import {
  calcularIndicadoresAutomaticosFondo,
  etiquetaTipoAbono,
  inversionistaPuedeVerReporte,
  usuarioPuedeEditarOneSheet,
  usuarioPuedeListarBackofficeOneSheet,
  validarIndicadoresOneSheet,
  validarMesOneSheet,
  validarResumenEjecutivo,
  type DatosOneSheet,
  type EstadoReporteMensualCodigo,
  type IndicadoresAutomaticosFondo,
  type IndicadoresOneSheetEditables,
  type MovimientoInversionMes,
  type ResumenInversionParticipe,
} from "../../lib/onesheet";
import { prisma as defaultPrisma } from "../fondos/prisma";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

export type CodigoErrorOneSheet =
  "NO_AUTENTICADO" | "NO_AUTORIZADO" | "NO_ENCONTRADO" | "VALIDACION";

export class ErrorOneSheet extends Error {
  readonly codigo: CodigoErrorOneSheet;

  constructor(codigo: CodigoErrorOneSheet, mensaje: string) {
    super(mensaje);
    this.name = "ErrorOneSheet";
    this.codigo = codigo;
  }
}

export function statusHttpErrorOneSheet(error: unknown): number {
  if (error instanceof ErrorOneSheet) {
    switch (error.codigo) {
      case "NO_AUTENTICADO":
        return 401;
      case "NO_AUTORIZADO":
        return 403;
      case "NO_ENCONTRADO":
        return 404;
      case "VALIDACION":
        return 400;
    }
  }
  return 400;
}

export interface ReporteMensualRegistro {
  id: string;
  fondoId: string;
  mes: string;
  resumenEjecutivo: string;
  indicadoresJson: unknown;
  estado: EstadoReporteMensualCodigo;
  publicadoPorId: string | null;
  publicadoPorCorreo: string | null;
  publicadoEn: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReporteMensualResumen extends ReporteMensualRegistro {
  fondo: {
    id: string;
    codigo: string;
    nombre: string;
    moneda: MonedaCodigo;
    tipoRenta: TipoRentaCodigo;
  };
}

export interface FondoBasicoOneSheet {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
  plazoMeses: number;
  tasaObjetivo: Decimal;
  fechaInicio: Date;
}

export interface FondoCompletoOneSheet extends FondoBasicoOneSheet {
  valoresCuota: {
    fecha: Date;
    valor: Decimal;
    moneda: MonedaCodigo;
  }[];
  operaciones: {
    id: string;
    nombre: string;
    tipo: TipoOperacionCodigo;
    estado: EstadoOperacionCodigo;
    monto: Decimal;
    moneda: MonedaCodigo;
  }[];
  suscripciones: {
    id: string;
    participeId: string;
    participeNombre: string;
    cuotas: Decimal;
    moneda: MonedaCodigo;
    aportes: {
      fecha: Date;
      monto: Decimal;
      moneda: MonedaCodigo;
    }[];
    abonos: {
      fechaProgramada: Date;
      fechaPagada: Date | null;
      tipo: TipoAbonoCodigo;
      moneda: MonedaCodigo;
      monto: Decimal;
      estado: EstadoAbonoCodigo;
    }[];
  }[];
}

export interface ContextoParticipeUsuario {
  participeId: string;
  nombre: string;
  fondosSuscritosIds: string[];
}

export interface GuardarBorradorInput {
  fondoId: string;
  mes: string;
  resumenEjecutivo: string;
  indicadoresJson: unknown;
  ipAddress?: string | null;
}

export interface PublicarOneSheetOpciones {
  ipAddress?: string | null;
}

export interface OpcionesInversionistaOneSheet {
  usuario?: UsuarioAcceso;
  participeId?: string;
  fondosSuscritosIds?: readonly string[];
}

export interface RepositorioOneSheet {
  buscarFondoBasicoPorId(fondoId: string): Promise<FondoBasicoOneSheet | null>;
  listarFondosBasicos(filtroIds?: readonly string[]): Promise<FondoBasicoOneSheet[]>;
  obtenerFondoCompleto(fondoId: string): Promise<FondoCompletoOneSheet | null>;
  buscarReportePorId(reporteId: string): Promise<ReporteMensualRegistro | null>;
  listarReportes(opciones: {
    fondoIds?: readonly string[];
    soloPublicados?: boolean;
  }): Promise<ReporteMensualResumen[]>;
  upsertBorrador(input: {
    fondoId: string;
    mes: string;
    resumenEjecutivo: string;
    indicadoresJson: IndicadoresOneSheetEditables;
    actorId: string;
    actorEmail: string | null;
    ipAddress: string | null;
  }): Promise<ReporteMensualRegistro>;
  publicarConAuditoria(input: {
    reporteId: string;
    fondoId: string;
    mes: string;
    actorId: string;
    actorEmail: string | null;
    publicadoEn: Date;
    ipAddress: string | null;
  }): Promise<ReporteMensualRegistro>;
  resolverParticipeYFondos(usuario: UsuarioAcceso): Promise<ContextoParticipeUsuario | null>;
  ahora?: () => Date;
}

function mesIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 7);
}

function fondosAsignadosBackoffice(usuario: UsuarioAcceso): string[] | undefined {
  if (usuario.rol === "ADMIN") {
    return undefined;
  }
  return usuario.asignaciones
    .filter((a) => a.rol === "BACKOFFICE" || a.rol === "ADMIN")
    .map((a) => a.fondoId);
}

function calcularResumenInversionParticipe(
  fondo: FondoCompletoOneSheet,
  automaticos: IndicadoresAutomaticosFondo,
  participeId: string,
  mes: string,
): ResumenInversionParticipe | null {
  const suscripcionesParticipe = fondo.suscripciones.filter((s) => s.participeId === participeId);
  if (suscripcionesParticipe.length === 0) {
    return null;
  }

  let cuotasTotal = CERO;
  const todosAportes: { fecha: Date; monto: Decimal; moneda: MonedaCodigo }[] = [];
  const todosAbonos: FondoCompletoOneSheet["suscripciones"][number]["abonos"] = [];
  const movimientosMes: MovimientoInversionMes[] = [];

  for (const susc of suscripcionesParticipe) {
    cuotasTotal = cuotasTotal.add(susc.cuotas);
    todosAportes.push(...susc.aportes);
    todosAbonos.push(...susc.abonos);

    for (const aporte of susc.aportes) {
      if (mesIso(aporte.fecha) === mes) {
        movimientosMes.push({
          fecha: aporte.fecha,
          concepto: "Aporte de cuotas",
          monto: {
            monto: aporte.monto.toDecimalPlaces(2, MODO_REDONDEO),
            moneda: aporte.moneda,
          },
          estado: "REGISTRADO",
        });
      }
    }

    for (const abono of susc.abonos) {
      const fechaRef =
        abono.estado === "PAGADO"
          ? (abono.fechaPagada ?? abono.fechaProgramada)
          : abono.fechaProgramada;
      if (mesIso(fechaRef) === mes) {
        movimientosMes.push({
          fecha: fechaRef,
          concepto: etiquetaTipoAbono(abono.tipo),
          monto: {
            monto: abono.monto.toDecimalPlaces(2, MODO_REDONDEO),
            moneda: abono.moneda,
          },
          estado: abono.estado,
        });
      }
    }
  }

  movimientosMes.sort((a, b) => a.fecha.getTime() - b.fecha.getTime());

  const aportado = calcularAportado(todosAportes, fondo.moneda);
  const utilidadCobrada = calcularUtilidadCobrada(todosAbonos, fondo.moneda);
  const capitalDevuelto = calcularCapitalDevuelto(todosAbonos, fondo.moneda);
  const valorActual = automaticos.valorCuotaMes
    ? valorActualSuscripcion(cuotasTotal, automaticos.valorCuotaMes, fondo.moneda)
    : { monto: CERO.toDecimalPlaces(2, MODO_REDONDEO), moneda: fondo.moneda };

  return {
    participeNombre: suscripcionesParticipe[0]?.participeNombre ?? "Partícipe",
    moneda: fondo.moneda,
    cuotas: cuotasTotal.toDecimalPlaces(8, MODO_REDONDEO),
    aportado,
    valorActual,
    utilidadCobrada,
    capitalDevuelto,
    movimientosMes,
  };
}

export function crearRepositorioPrismaOneSheet(prisma: PrismaClient): RepositorioOneSheet {
  return {
    async buscarFondoBasicoPorId(fondoId) {
      const fondo = await prisma.fondo.findUnique({
        where: { id: fondoId },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
          tipoRenta: true,
          estado: true,
          plazoMeses: true,
          tasaObjetivo: true,
          fechaInicio: true,
        },
      });
      return fondo;
    },

    async listarFondosBasicos(filtroIds) {
      if (filtroIds && filtroIds.length === 0) {
        return [];
      }
      return prisma.fondo.findMany({
        where: filtroIds ? { id: { in: [...filtroIds] } } : undefined,
        orderBy: { codigo: "asc" },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
          tipoRenta: true,
          estado: true,
          plazoMeses: true,
          tasaObjetivo: true,
          fechaInicio: true,
        },
      });
    },

    async obtenerFondoCompleto(fondoId) {
      const fondo = await prisma.fondo.findUnique({
        where: { id: fondoId },
        include: {
          valoresCuota: {
            orderBy: { fecha: "asc" },
            select: {
              fecha: true,
              valor: true,
              moneda: true,
            },
          },
          operaciones: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              nombre: true,
              tipo: true,
              estado: true,
              monto: true,
              moneda: true,
            },
          },
          suscripciones: {
            include: {
              participe: {
                select: {
                  id: true,
                  nombre: true,
                },
              },
              aportes: {
                select: {
                  fecha: true,
                  monto: true,
                  moneda: true,
                },
              },
              abonos: {
                select: {
                  fechaProgramada: true,
                  fechaPagada: true,
                  tipo: true,
                  moneda: true,
                  monto: true,
                  estado: true,
                },
              },
            },
          },
        },
      });

      if (!fondo) {
        return null;
      }

      return {
        id: fondo.id,
        codigo: fondo.codigo,
        nombre: fondo.nombre,
        moneda: fondo.moneda,
        tipoRenta: fondo.tipoRenta,
        estado: fondo.estado,
        plazoMeses: fondo.plazoMeses,
        tasaObjetivo: fondo.tasaObjetivo,
        fechaInicio: fondo.fechaInicio,
        valoresCuota: fondo.valoresCuota,
        operaciones: fondo.operaciones,
        suscripciones: fondo.suscripciones.map((s) => ({
          id: s.id,
          participeId: s.participeId,
          participeNombre: s.participe.nombre,
          cuotas: s.cuotas,
          moneda: s.moneda,
          aportes: s.aportes,
          abonos: s.abonos,
        })),
      };
    },

    async buscarReportePorId(reporteId) {
      return prisma.reporteMensual.findUnique({
        where: { id: reporteId },
      });
    },

    async listarReportes({ fondoIds, soloPublicados }) {
      if (fondoIds && fondoIds.length === 0) {
        return [];
      }
      return prisma.reporteMensual.findMany({
        where: {
          ...(fondoIds ? { fondoId: { in: [...fondoIds] } } : {}),
          ...(soloPublicados ? { estado: "PUBLICADO" } : {}),
        },
        orderBy: [{ mes: "desc" }, { updatedAt: "desc" }],
        include: {
          fondo: {
            select: {
              id: true,
              codigo: true,
              nombre: true,
              moneda: true,
              tipoRenta: true,
            },
          },
        },
      });
    },

    async upsertBorrador(input) {
      return prisma.$transaction(async (tx) => {
        const reporte = await tx.reporteMensual.upsert({
          where: {
            fondoId_mes: {
              fondoId: input.fondoId,
              mes: input.mes,
            },
          },
          create: {
            fondoId: input.fondoId,
            mes: input.mes,
            resumenEjecutivo: input.resumenEjecutivo,
            indicadoresJson: input.indicadoresJson as unknown as Prisma.InputJsonValue,
            estado: "BORRADOR",
            publicadoPorId: null,
            publicadoPorCorreo: null,
            publicadoEn: null,
          },
          update: {
            resumenEjecutivo: input.resumenEjecutivo,
            indicadoresJson: input.indicadoresJson as unknown as Prisma.InputJsonValue,
            estado: "BORRADOR",
            publicadoPorId: null,
            publicadoPorCorreo: null,
            publicadoEn: null,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "ONESHEET_BORRADOR_GUARDADO",
            entityType: "ReporteMensual",
            entityId: reporte.id,
            metadata: {
              fondoId: reporte.fondoId,
              mes: reporte.mes,
            },
            ipAddress: input.ipAddress,
          },
        });

        return reporte;
      });
    },

    async publicarConAuditoria(input) {
      return prisma.$transaction(async (tx) => {
        const actualizado = await tx.reporteMensual.update({
          where: { id: input.reporteId },
          data: {
            estado: "PUBLICADO",
            publicadoPorId: input.actorId,
            publicadoPorCorreo: input.actorEmail,
            publicadoEn: input.publicadoEn,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "ONESHEET_PUBLICADO",
            entityType: "ReporteMensual",
            entityId: actualizado.id,
            metadata: {
              fondoId: input.fondoId,
              mes: input.mes,
            },
            ipAddress: input.ipAddress,
          },
        });

        return actualizado;
      });
    },

    async resolverParticipeYFondos(usuario) {
      const porUsuarioId = await prisma.participe.findUnique({
        where: { usuarioId: usuario.id },
        select: {
          id: true,
          nombre: true,
          suscripciones: {
            select: {
              fondoId: true,
            },
          },
        },
      });

      if (porUsuarioId) {
        return {
          participeId: porUsuarioId.id,
          nombre: porUsuarioId.nombre,
          fondosSuscritosIds: Array.from(new Set(porUsuarioId.suscripciones.map((s) => s.fondoId))),
        };
      }

      if (!usuario.email) {
        return null;
      }

      const porCorreoSinVinculo = await prisma.participe.findFirst({
        where: {
          correo: usuario.email,
          usuarioId: null,
        },
        select: {
          id: true,
          nombre: true,
          suscripciones: {
            select: {
              fondoId: true,
            },
          },
        },
      });

      if (!porCorreoSinVinculo) {
        return null;
      }

      return {
        participeId: porCorreoSinVinculo.id,
        nombre: porCorreoSinVinculo.nombre,
        fondosSuscritosIds: Array.from(
          new Set(porCorreoSinVinculo.suscripciones.map((s) => s.fondoId)),
        ),
      };
    },
  };
}

export function crearServicioOneSheet(deps: RepositorioOneSheet) {
  const reloj = deps.ahora ?? (() => new Date());

  return {
    async guardarBorradorOneSheet(
      usuario: UsuarioAcceso | null,
      input: GuardarBorradorInput,
    ): Promise<ReporteMensualRegistro> {
      if (!usuario) {
        throw new ErrorOneSheet("NO_AUTENTICADO", "Debes iniciar sesión para editar el One Sheet.");
      }

      const fondoId = typeof input.fondoId === "string" ? input.fondoId.trim() : "";
      if (!fondoId) {
        throw new ErrorOneSheet("VALIDACION", "Selecciona un fondo válido.");
      }

      if (!usuarioPuedeEditarOneSheet(usuario, fondoId)) {
        throw new ErrorOneSheet(
          "NO_AUTORIZADO",
          "No tienes permiso para editar el One Sheet de este fondo.",
        );
      }

      let mes: string;
      let resumenEjecutivo: string;
      let indicadoresValidados: IndicadoresOneSheetEditables;
      try {
        mes = validarMesOneSheet(input.mes);
        resumenEjecutivo = validarResumenEjecutivo(input.resumenEjecutivo);
        indicadoresValidados = validarIndicadoresOneSheet(input.indicadoresJson);
      } catch (error) {
        throw new ErrorOneSheet(
          "VALIDACION",
          error instanceof Error ? error.message : "Los datos del One Sheet no son válidos.",
        );
      }

      const fondo = await deps.buscarFondoBasicoPorId(fondoId);
      if (!fondo) {
        throw new ErrorOneSheet("NO_ENCONTRADO", "El fondo indicado no existe.");
      }

      return deps.upsertBorrador({
        fondoId,
        mes,
        resumenEjecutivo,
        indicadoresJson: indicadoresValidados,
        actorId: usuario.id,
        actorEmail: usuario.email ?? null,
        ipAddress: input.ipAddress ?? null,
      });
    },

    async publicarOneSheet(
      usuario: UsuarioAcceso | null,
      reporteId: string,
      opciones?: PublicarOneSheetOpciones,
    ): Promise<ReporteMensualRegistro> {
      if (!usuario) {
        throw new ErrorOneSheet(
          "NO_AUTENTICADO",
          "Debes iniciar sesión para publicar el One Sheet.",
        );
      }

      const id = reporteId.trim();
      if (!id) {
        throw new ErrorOneSheet("VALIDACION", "El identificador del reporte no es válido.");
      }

      const reporte = await deps.buscarReportePorId(id);
      if (!reporte) {
        throw new ErrorOneSheet("NO_ENCONTRADO", "No se encontró el One Sheet solicitado.");
      }

      if (!usuarioPuedeEditarOneSheet(usuario, reporte.fondoId)) {
        throw new ErrorOneSheet(
          "NO_AUTORIZADO",
          "No tienes permiso para publicar el One Sheet de este fondo.",
        );
      }

      try {
        validarIndicadoresOneSheet(reporte.indicadoresJson);
        validarResumenEjecutivo(reporte.resumenEjecutivo);
      } catch (error) {
        throw new ErrorOneSheet(
          "VALIDACION",
          error instanceof Error
            ? `No se puede publicar el borrador porque tiene datos inválidos: ${error.message}`
            : "No se puede publicar un borrador con datos inválidos.",
        );
      }

      return deps.publicarConAuditoria({
        reporteId: reporte.id,
        fondoId: reporte.fondoId,
        mes: reporte.mes,
        actorId: usuario.id,
        actorEmail: usuario.email ?? null,
        publicadoEn: reloj(),
        ipAddress: opciones?.ipAddress ?? null,
      });
    },

    async listarFondosBackofficeParaOneSheet(
      usuario: UsuarioAcceso | null,
    ): Promise<FondoBasicoOneSheet[]> {
      if (!usuario) {
        throw new ErrorOneSheet("NO_AUTENTICADO", "Debes iniciar sesión.");
      }
      if (!usuarioPuedeListarBackofficeOneSheet(usuario)) {
        throw new ErrorOneSheet("NO_AUTORIZADO", "No tienes acceso a backoffice.");
      }

      const filtroIds = fondosAsignadosBackoffice(usuario);
      return deps.listarFondosBasicos(filtroIds);
    },

    async listarReportesBackoffice(
      usuario: UsuarioAcceso | null,
      fondoId?: string,
    ): Promise<ReporteMensualResumen[]> {
      if (!usuario) {
        throw new ErrorOneSheet("NO_AUTENTICADO", "Debes iniciar sesión.");
      }

      if (fondoId) {
        if (!usuarioPuedeEditarOneSheet(usuario, fondoId)) {
          throw new ErrorOneSheet(
            "NO_AUTORIZADO",
            "No tienes permiso para consultar los reportes de este fondo.",
          );
        }
        return deps.listarReportes({ fondoIds: [fondoId] });
      }

      if (!usuarioPuedeListarBackofficeOneSheet(usuario)) {
        throw new ErrorOneSheet("NO_AUTORIZADO", "No tienes acceso a backoffice.");
      }

      const filtroIds = fondosAsignadosBackoffice(usuario);
      return deps.listarReportes({ fondoIds: filtroIds });
    },

    async listarReportesPublicadosInversionista(
      usuario: UsuarioAcceso | null,
    ): Promise<ReporteMensualResumen[]> {
      if (!usuario) {
        throw new ErrorOneSheet("NO_AUTENTICADO", "Debes iniciar sesión.");
      }
      if (usuario.rol !== "INVERSIONISTA") {
        throw new ErrorOneSheet(
          "NO_AUTORIZADO",
          "Esta vista está disponible solo para inversionistas.",
        );
      }

      const contexto = await deps.resolverParticipeYFondos(usuario);
      if (!contexto || contexto.fondosSuscritosIds.length === 0) {
        return [];
      }

      const reportes = await deps.listarReportes({
        fondoIds: contexto.fondosSuscritosIds,
        soloPublicados: true,
      });

      return reportes.filter((reporte) =>
        inversionistaPuedeVerReporte(reporte, contexto.fondosSuscritosIds),
      );
    },

    async resolverContextoInversionista(
      usuario: UsuarioAcceso | null,
    ): Promise<ContextoParticipeUsuario | null> {
      if (!usuario || usuario.rol !== "INVERSIONISTA") {
        return null;
      }
      return deps.resolverParticipeYFondos(usuario);
    },

    async calcularAutomaticosParaEditor(
      usuario: UsuarioAcceso | null,
      fondoId: string,
      mes: string,
    ): Promise<{ fondo: FondoBasicoOneSheet; automaticos: IndicadoresAutomaticosFondo }> {
      if (!usuario) {
        throw new ErrorOneSheet("NO_AUTENTICADO", "Debes iniciar sesión.");
      }
      if (!usuarioPuedeEditarOneSheet(usuario, fondoId)) {
        throw new ErrorOneSheet("NO_AUTORIZADO", "No tienes permiso para acceder a este fondo.");
      }

      const mesValido = validarMesOneSheet(mes);
      const fondoCompleto = await deps.obtenerFondoCompleto(fondoId);
      if (!fondoCompleto) {
        throw new ErrorOneSheet("NO_ENCONTRADO", "El fondo solicitado no existe.");
      }

      const automaticos = calcularIndicadoresAutomaticosFondo({
        mes: mesValido,
        moneda: fondoCompleto.moneda,
        valoresCuota: fondoCompleto.valoresCuota,
        suscripciones: fondoCompleto.suscripciones,
        abonos: fondoCompleto.suscripciones.flatMap((s) => s.abonos),
        operaciones: fondoCompleto.operaciones,
      });

      return {
        fondo: {
          id: fondoCompleto.id,
          codigo: fondoCompleto.codigo,
          nombre: fondoCompleto.nombre,
          moneda: fondoCompleto.moneda,
          tipoRenta: fondoCompleto.tipoRenta,
          estado: fondoCompleto.estado,
          plazoMeses: fondoCompleto.plazoMeses,
          tasaObjetivo: fondoCompleto.tasaObjetivo,
          fechaInicio: fondoCompleto.fechaInicio,
        },
        automaticos,
      };
    },

    async obtenerDatosOneSheet(
      reporteId: string,
      opcionesInversionista?: OpcionesInversionistaOneSheet,
    ): Promise<DatosOneSheet> {
      const reporte = await deps.buscarReportePorId(reporteId);
      if (!reporte) {
        throw new ErrorOneSheet("NO_ENCONTRADO", "No se encontró el One Sheet solicitado.");
      }

      let participeIdFiltro: string | null = null;
      if (opcionesInversionista) {
        let fondosSuscritosIds: readonly string[] = opcionesInversionista.fondosSuscritosIds ?? [];
        if (opcionesInversionista.participeId) {
          participeIdFiltro = opcionesInversionista.participeId;
        }
        if (opcionesInversionista.usuario && !opcionesInversionista.fondosSuscritosIds) {
          const contexto = await deps.resolverParticipeYFondos(opcionesInversionista.usuario);
          fondosSuscritosIds = contexto?.fondosSuscritosIds ?? [];
          if (!participeIdFiltro) {
            participeIdFiltro = contexto?.participeId ?? null;
          }
        }

        if (!inversionistaPuedeVerReporte(reporte, fondosSuscritosIds)) {
          throw new ErrorOneSheet(
            "NO_AUTORIZADO",
            "No tienes permiso para acceder a este One Sheet.",
          );
        }
      }

      const fondoCompleto = await deps.obtenerFondoCompleto(reporte.fondoId);
      if (!fondoCompleto) {
        throw new ErrorOneSheet("NO_ENCONTRADO", "El fondo asociado al reporte no existe.");
      }

      const editables = validarIndicadoresOneSheet(reporte.indicadoresJson);
      const automaticos = calcularIndicadoresAutomaticosFondo({
        mes: reporte.mes,
        moneda: fondoCompleto.moneda,
        valoresCuota: fondoCompleto.valoresCuota,
        suscripciones: fondoCompleto.suscripciones,
        abonos: fondoCompleto.suscripciones.flatMap((s) => s.abonos),
        operaciones: fondoCompleto.operaciones,
      });

      const miInversion = participeIdFiltro
        ? calcularResumenInversionParticipe(
            fondoCompleto,
            automaticos,
            participeIdFiltro,
            reporte.mes,
          )
        : null;

      return {
        reporteId: reporte.id,
        mes: reporte.mes,
        estado: reporte.estado,
        resumenEjecutivo: reporte.resumenEjecutivo,
        publicadoEn: reporte.publicadoEn,
        publicadoPorCorreo: reporte.publicadoPorCorreo,
        fondo: {
          id: fondoCompleto.id,
          codigo: fondoCompleto.codigo,
          nombre: fondoCompleto.nombre,
          moneda: fondoCompleto.moneda,
          tipoRenta: fondoCompleto.tipoRenta,
          estado: fondoCompleto.estado,
          plazoMeses: fondoCompleto.plazoMeses,
          tasaObjetivo: fondoCompleto.tasaObjetivo,
          fechaInicio: fondoCompleto.fechaInicio,
        },
        editables,
        automaticos,
        miInversion,
      };
    },
  };
}

const servicioPorDefecto = crearServicioOneSheet(crearRepositorioPrismaOneSheet(defaultPrisma));

export const guardarBorradorOneSheet = servicioPorDefecto.guardarBorradorOneSheet;
export const publicarOneSheet = servicioPorDefecto.publicarOneSheet;
export const listarFondosBackofficeParaOneSheet =
  servicioPorDefecto.listarFondosBackofficeParaOneSheet;
export const listarReportesBackoffice = servicioPorDefecto.listarReportesBackoffice;
export const listarReportesPublicadosInversionista =
  servicioPorDefecto.listarReportesPublicadosInversionista;
export const resolverContextoInversionista = servicioPorDefecto.resolverContextoInversionista;
export const calcularAutomaticosParaEditor = servicioPorDefecto.calcularAutomaticosParaEditor;
export const obtenerDatosOneSheet = servicioPorDefecto.obtenerDatosOneSheet;
