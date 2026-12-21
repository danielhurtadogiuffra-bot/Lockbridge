import { Prisma } from "@prisma/client";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  ErrorCierre,
  calcularResumenFlujoMensual,
  calcularValorCuota,
  construirHistorialCierres,
  construirPayloadOneSheetDesdeCierre,
  construirSerieCierresVigentes,
  construirSerieReferenciaVista,
  enriquecerFlujosMensuales,
  exigirIdNoVacio,
  validarComentarioFlujo,
  validarMesCierre,
  validarMonedaFondo,
  validarMontoFlujo,
  validarMotivoAjuste,
  validarNumeroCuotas,
  validarObservaciones,
  validarPatrimonioNeto,
  type CierreMensualConVariacion,
  type CierreMensualRegistro,
  type CierreMensualVista,
  type DatosInicialesCierreVista,
  type FlujoMensualCalculado,
  type FlujoMensualVista,
  type FondoResumenCierre,
} from "../../lib/cierre";
import { prisma as defaultPrisma } from "../fondos/prisma";
import {
  guardarBorradorOneSheet as guardarBorradorOneSheetDefault,
  type GuardarBorradorInput,
  type ReporteMensualRegistro,
} from "../onesheet";
import { crearRepositorioPrismaCierre, type RepositorioCierre } from "./repositorio-prisma";

const CERO = new Prisma.Decimal(0);

export type GuardarBorradorOneSheetFn = (
  usuario: UsuarioAcceso | null,
  input: GuardarBorradorInput,
) => Promise<ReporteMensualRegistro>;

export interface GuardarBorradorCierreInput {
  fondoId: unknown;
  mes: unknown;
  moneda?: unknown;
  patrimonioNeto: unknown;
  numeroCuotas: unknown;
  observaciones?: unknown;
  ipAddress?: string | null;
}

export interface AprobarCierreInput {
  cierreId: unknown;
  ipAddress?: string | null;
}

export interface RegistrarAjusteCierreInput {
  cierreOrigenId: unknown;
  moneda?: unknown;
  patrimonioNeto: unknown;
  numeroCuotas: unknown;
  motivoAjuste: unknown;
  observaciones?: unknown;
  ipAddress?: string | null;
}

export interface GuardarFlujoMensualInput {
  fondoId: unknown;
  mes: unknown;
  moneda?: unknown;
  flujoProyectado: unknown;
  flujoReal: unknown;
  comentario?: unknown;
  ipAddress?: string | null;
}

export interface GenerarOneSheetDesdeCierreInput {
  cierreId: unknown;
  ipAddress?: string | null;
}

export interface ResultadoGenerarOneSheetCierre {
  cierre: CierreMensualVista;
  reporteId: string;
  enlaceOneSheet: string;
}

function fondosAdministrables(usuario: UsuarioAcceso): string[] | undefined {
  if (usuario.rol === "ADMIN") {
    return undefined;
  }
  return usuario.asignaciones
    .filter((a) => a.rol === "BACKOFFICE" || a.rol === "ADMIN")
    .map((a) => a.fondoId);
}

function exigirBackoffice(usuario: UsuarioAcceso | null): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorCierre("NO_AUTENTICADO", "Debes iniciar sesión para acceder al cierre mensual.");
  }
  if (!puede(usuario, "portal:backoffice")) {
    throw new ErrorCierre("NO_AUTORIZADO", "No tienes permiso para operar en Backoffice.");
  }
  return usuario;
}

function exigirPermisoFondo(usuario: UsuarioAcceso | null, fondoId: string): UsuarioAcceso {
  const autenticado = exigirBackoffice(usuario);
  if (!puede(autenticado, "fondo:administrar", fondoId)) {
    throw new ErrorCierre(
      "NO_AUTORIZADO",
      "No tienes permiso para gestionar el cierre mensual de este fondo.",
    );
  }
  return autenticado;
}

export function serializarCierreVista(cierre: CierreMensualConVariacion): CierreMensualVista {
  return {
    id: cierre.id,
    fondoId: cierre.fondoId,
    mes: cierre.mes,
    moneda: cierre.moneda,
    patrimonioNeto: cierre.patrimonioNeto.toFixed(2),
    numeroCuotas: cierre.numeroCuotas.toFixed(8),
    valorCuota: cierre.valorCuota.toFixed(8),
    valorCuotaAnterior: cierre.valorCuotaAnterior ? cierre.valorCuotaAnterior.toFixed(8) : null,
    variacionMensualPorcentaje: cierre.variacionMensualPorcentaje
      ? cierre.variacionMensualPorcentaje.toFixed(2)
      : null,
    estado: cierre.estado,
    version: cierre.version,
    cierreOrigenId: cierre.cierreOrigenId,
    motivoAjuste: cierre.motivoAjuste,
    observaciones: cierre.observaciones,
    creadoPorCorreo: cierre.creadoPorCorreo,
    aprobadoPorCorreo: cierre.aprobadoPorCorreo,
    aprobadoEn: cierre.aprobadoEn ? cierre.aprobadoEn.toISOString() : null,
    oneSheetReporteId: cierre.oneSheetReporteId,
    oneSheetGeneradoEn: cierre.oneSheetGeneradoEn ? cierre.oneSheetGeneradoEn.toISOString() : null,
    createdAt: cierre.createdAt.toISOString(),
    updatedAt: cierre.updatedAt.toISOString(),
    cantidadAjustes: cierre.cantidadAjustes,
    tieneVersionesPosteriores: cierre.tieneVersionesPosteriores,
  };
}

export function serializarFlujoVista(flujo: FlujoMensualCalculado): FlujoMensualVista {
  return {
    id: flujo.id,
    fondoId: flujo.fondoId,
    mes: flujo.mes,
    moneda: flujo.moneda,
    flujoProyectado: flujo.flujoProyectado.toFixed(2),
    flujoReal: flujo.flujoReal.toFixed(2),
    desviacionMonto: flujo.resumen.desviacionMonto.toFixed(2),
    desviacionPorcentaje: flujo.resumen.desviacionPorcentaje
      ? flujo.resumen.desviacionPorcentaje.toFixed(2)
      : null,
    comparativa: flujo.resumen.comparativa,
    fraseResumen: flujo.resumen.fraseResumen,
    comentario: flujo.comentario,
    actualizadoPorCorreo: flujo.actualizadoPorCorreo,
    updatedAt: flujo.updatedAt.toISOString(),
  };
}

function enriquecerUnoDesdeLista(
  registro: CierreMensualRegistro,
  todos: readonly CierreMensualRegistro[],
): CierreMensualConVariacion {
  const reemplazo = todos.some((c) => c.id === registro.id)
    ? todos.map((c) => (c.id === registro.id ? registro : c))
    : [...todos, registro];
  const historial = construirHistorialCierres(reemplazo);
  const encontrado = historial.find((c) => c.id === registro.id);
  if (encontrado) {
    return encontrado;
  }
  return {
    ...registro,
    valorCuotaAnterior: null,
    variacionMensualPorcentaje: null,
    cantidadAjustes: 0,
    tieneVersionesPosteriores: false,
  };
}

export function crearServicioCierre(
  deps: RepositorioCierre,
  guardarBorradorOneSheetFn: GuardarBorradorOneSheetFn = guardarBorradorOneSheetDefault,
) {
  const reloj = deps.ahora ?? (() => new Date());

  return {
    async listarFondosParaCierre(usuario: UsuarioAcceso | null): Promise<FondoResumenCierre[]> {
      const autenticado = exigirBackoffice(usuario);
      return deps.listarFondos(fondosAdministrables(autenticado));
    },

    async obtenerDatosCierreFondo(
      usuario: UsuarioAcceso | null,
      fondoIdCrudo: string,
      mesCrudo?: string,
    ): Promise<DatosInicialesCierreVista> {
      const fondoId = exigirIdNoVacio(fondoIdCrudo, "un fondo");
      exigirPermisoFondo(usuario, fondoId);

      const datos = await deps.obtenerDatosFondoCierre(fondoId);
      if (!datos) {
        throw new ErrorCierre("NO_ENCONTRADO", "El fondo solicitado no existe.");
      }

      const cierresVigentes = construirSerieCierresVigentes(datos.cierres);
      const historialCierres = construirHistorialCierres(datos.cierres);
      const flujos = enriquecerFlujosMensuales(datos.flujos);
      const serieReferencia = construirSerieReferenciaVista(datos.valoresCuota);

      let mesSeleccionado: string;
      if (mesCrudo) {
        try {
          mesSeleccionado = validarMesCierre(mesCrudo);
        } catch {
          mesSeleccionado =
            cierresVigentes[0]?.mes ?? serieReferencia[0]?.mes ?? reloj().toISOString().slice(0, 7);
        }
      } else {
        mesSeleccionado =
          cierresVigentes[0]?.mes ?? serieReferencia[0]?.mes ?? reloj().toISOString().slice(0, 7);
      }

      const vcUltimo =
        datos.valoresCuota.length > 0 ? datos.valoresCuota[datos.valoresCuota.length - 1]! : null;
      const patrimonioSugerido = vcUltimo
        ? datos.cuotasSuscritasActuales
            .mul(vcUltimo.valor)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : CERO;

      return {
        fondo: datos.fondo,
        mesSeleccionado,
        cuotasSuscritasActuales: datos.cuotasSuscritasActuales.toFixed(8),
        patrimonioSugerido: patrimonioSugerido.toFixed(2),
        valorCuotaSugerido: vcUltimo ? vcUltimo.valor.toFixed(8) : null,
        fechaReferenciaSugerida: vcUltimo ? vcUltimo.fecha.toISOString().slice(0, 10) : null,
        cierresVigentes: cierresVigentes.map(serializarCierreVista),
        historialCierres: historialCierres.map(serializarCierreVista),
        flujos: flujos.map(serializarFlujoVista),
        serieReferencia,
      };
    },

    async guardarBorradorCierre(
      usuario: UsuarioAcceso | null,
      input: GuardarBorradorCierreInput,
    ): Promise<CierreMensualVista> {
      const fondoId = exigirIdNoVacio(input.fondoId, "un fondo");
      const actor = exigirPermisoFondo(usuario, fondoId);

      const fondo = await deps.buscarFondoPorId(fondoId);
      if (!fondo) {
        throw new ErrorCierre("NO_ENCONTRADO", "El fondo indicado no existe.");
      }

      const mes = validarMesCierre(input.mes);
      const moneda = validarMonedaFondo(input.moneda, fondo.moneda);
      const patrimonioNeto = validarPatrimonioNeto(input.patrimonioNeto);
      const numeroCuotas = validarNumeroCuotas(input.numeroCuotas);
      const valorCuota = calcularValorCuota(patrimonioNeto, numeroCuotas);
      const observaciones = validarObservaciones(input.observaciones);

      const guardado = await deps.guardarBorradorConAuditoria({
        fondoId: fondo.id,
        mes,
        moneda,
        patrimonioNeto,
        numeroCuotas,
        valorCuota,
        observaciones,
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        ipAddress: input.ipAddress ?? null,
      });

      const datos = await deps.obtenerDatosFondoCierre(fondo.id);
      return serializarCierreVista(enriquecerUnoDesdeLista(guardado, datos?.cierres ?? [guardado]));
    },

    async aprobarCierre(
      usuario: UsuarioAcceso | null,
      input: AprobarCierreInput,
    ): Promise<CierreMensualVista> {
      const cierreId = exigirIdNoVacio(input.cierreId, "un cierre");
      const actorBase = exigirBackoffice(usuario);

      const cierre = await deps.buscarCierrePorId(cierreId);
      if (!cierre) {
        throw new ErrorCierre("NO_ENCONTRADO", "No se encontró el cierre solicitado.");
      }

      const actor = exigirPermisoFondo(actorBase, cierre.fondoId);

      const aprobado = await deps.aprobarCierreConAuditoria({
        cierreId: cierre.id,
        fondoId: cierre.fondoId,
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        aprobadoEn: reloj(),
        ipAddress: input.ipAddress ?? null,
      });

      const datos = await deps.obtenerDatosFondoCierre(cierre.fondoId);
      return serializarCierreVista(enriquecerUnoDesdeLista(aprobado, datos?.cierres ?? [aprobado]));
    },

    async registrarAjusteCierre(
      usuario: UsuarioAcceso | null,
      input: RegistrarAjusteCierreInput,
    ): Promise<CierreMensualVista> {
      const cierreOrigenId = exigirIdNoVacio(input.cierreOrigenId, "el cierre a ajustar");
      const actorBase = exigirBackoffice(usuario);

      const origen = await deps.buscarCierrePorId(cierreOrigenId);
      if (!origen) {
        throw new ErrorCierre("NO_ENCONTRADO", "No se encontró el cierre origen.");
      }

      const actor = exigirPermisoFondo(actorBase, origen.fondoId);
      const fondo = await deps.buscarFondoPorId(origen.fondoId);
      if (!fondo) {
        throw new ErrorCierre("NO_ENCONTRADO", "El fondo asociado no existe.");
      }

      const moneda = validarMonedaFondo(input.moneda, fondo.moneda);
      const patrimonioNeto = validarPatrimonioNeto(input.patrimonioNeto);
      const numeroCuotas = validarNumeroCuotas(input.numeroCuotas);
      const valorCuota = calcularValorCuota(patrimonioNeto, numeroCuotas);
      const motivoAjuste = validarMotivoAjuste(input.motivoAjuste);
      const observaciones = validarObservaciones(input.observaciones);

      const ajuste = await deps.crearAjusteConAuditoria({
        cierreOrigenId: origen.id,
        fondoId: origen.fondoId,
        mes: origen.mes,
        moneda,
        patrimonioNeto,
        numeroCuotas,
        valorCuota,
        motivoAjuste,
        observaciones,
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        aprobadoEn: reloj(),
        ipAddress: input.ipAddress ?? null,
      });

      const datos = await deps.obtenerDatosFondoCierre(origen.fondoId);
      return serializarCierreVista(
        enriquecerUnoDesdeLista(ajuste, datos?.cierres ?? [origen, ajuste]),
      );
    },

    async guardarFlujoMensual(
      usuario: UsuarioAcceso | null,
      input: GuardarFlujoMensualInput,
    ): Promise<FlujoMensualVista> {
      const fondoId = exigirIdNoVacio(input.fondoId, "un fondo");
      const actor = exigirPermisoFondo(usuario, fondoId);

      const fondo = await deps.buscarFondoPorId(fondoId);
      if (!fondo) {
        throw new ErrorCierre("NO_ENCONTRADO", "El fondo indicado no existe.");
      }

      const mes = validarMesCierre(input.mes);
      const moneda = validarMonedaFondo(input.moneda, fondo.moneda);
      const flujoProyectado = validarMontoFlujo(input.flujoProyectado, "el flujo proyectado");
      const flujoReal = validarMontoFlujo(input.flujoReal, "el flujo real");
      const comentario = validarComentarioFlujo(input.comentario);
      const resumen = calcularResumenFlujoMensual(mes, moneda, flujoProyectado, flujoReal);

      const guardado = await deps.guardarFlujoConAuditoria({
        fondoId: fondo.id,
        mes,
        moneda,
        flujoProyectado,
        flujoReal,
        desviacionMonto: resumen.desviacionMonto,
        desviacionPorcentaje: resumen.desviacionPorcentaje,
        comentario,
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        ipAddress: input.ipAddress ?? null,
      });

      return serializarFlujoVista({
        ...guardado,
        resumen,
      });
    },

    async generarOneSheetDesdeCierre(
      usuario: UsuarioAcceso | null,
      input: GenerarOneSheetDesdeCierreInput,
    ): Promise<ResultadoGenerarOneSheetCierre> {
      const cierreId = exigirIdNoVacio(input.cierreId, "un cierre");
      const actorBase = exigirBackoffice(usuario);

      const cierre = await deps.buscarCierrePorId(cierreId);
      if (!cierre) {
        throw new ErrorCierre("NO_ENCONTRADO", "No se encontró el cierre solicitado.");
      }

      const actor = exigirPermisoFondo(actorBase, cierre.fondoId);
      const datos = await deps.obtenerDatosFondoCierre(cierre.fondoId);
      if (!datos) {
        throw new ErrorCierre("NO_ENCONTRADO", "No se encontró el fondo del cierre.");
      }

      const cierreEnriquecido = enriquecerUnoDesdeLista(cierre, datos.cierres);
      const flujosCalculados = enriquecerFlujosMensuales(datos.flujos);

      const payloadOneSheet = construirPayloadOneSheetDesdeCierre({
        fondo: datos.fondo,
        cierre: cierreEnriquecido,
        flujos: flujosCalculados,
      });

      let reporte: ReporteMensualRegistro;
      try {
        reporte = await guardarBorradorOneSheetFn(actor, {
          fondoId: payloadOneSheet.fondoId,
          mes: payloadOneSheet.mes,
          resumenEjecutivo: payloadOneSheet.resumenEjecutivo,
          indicadoresJson: payloadOneSheet.indicadoresJson,
          ipAddress: input.ipAddress ?? null,
        });
      } catch (error) {
        throw new ErrorCierre(
          "ERROR_ONESHEET",
          error instanceof Error
            ? `No se pudo generar el borrador del One Sheet: ${error.message}`
            : "No se pudo generar el borrador del One Sheet.",
        );
      }

      const actualizado = await deps.registrarOneSheetEnCierreConAuditoria({
        cierreId: cierre.id,
        reporteId: reporte.id,
        fondoId: cierre.fondoId,
        mes: cierre.mes,
        version: cierre.version,
        valorCuota: cierre.valorCuota,
        estado: cierre.estado,
        generadoEn: reloj(),
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        ipAddress: input.ipAddress ?? null,
      });

      const cierreFinal = enriquecerUnoDesdeLista(actualizado, datos.cierres);
      const query = new URLSearchParams({
        fondoId: cierre.fondoId,
        mes: cierre.mes,
      });

      return {
        cierre: serializarCierreVista(cierreFinal),
        reporteId: reporte.id,
        enlaceOneSheet: `/backoffice/one-sheet?${query.toString()}`,
      };
    },
  };
}

const servicioPorDefecto = crearServicioCierre(
  crearRepositorioPrismaCierre(defaultPrisma),
  guardarBorradorOneSheetDefault,
);

export const listarFondosParaCierre = servicioPorDefecto.listarFondosParaCierre;
export const obtenerDatosCierreFondo = servicioPorDefecto.obtenerDatosCierreFondo;
export const guardarBorradorCierre = servicioPorDefecto.guardarBorradorCierre;
export const aprobarCierre = servicioPorDefecto.aprobarCierre;
export const registrarAjusteCierre = servicioPorDefecto.registrarAjusteCierre;
export const guardarFlujoMensual = servicioPorDefecto.guardarFlujoMensual;
export const generarOneSheetDesdeCierre = servicioPorDefecto.generarOneSheetDesdeCierre;
