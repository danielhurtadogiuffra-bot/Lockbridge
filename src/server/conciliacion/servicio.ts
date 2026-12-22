import path from "node:path";
import { ErrorLectorExtracto, leerExtractoInterbank } from "../../integrations/banco";
import { debeConfigurarSegundoFactor, puede } from "../../lib/acceso";
import {
  CODIGOS_CATEGORIA_GASTO,
  ETIQUETA_CATEGORIA_GASTO,
  ErrorConciliacion,
  formatearFechaCortaConciliacion,
  formatearMontoConciliacion,
  generarSugerenciasConciliacion,
  limpiarNotaConciliacion,
  type CategoriaGastoBancario,
  type CuentaConciliacionDTO,
  type EstadoConciliacionMovimiento,
  type FondoConciliacionDTO,
  type MovimientoConciliacionDTO,
  type OpcionCandidatoDTO,
  type PanelConciliacionDTO,
  type ResultadoCargaExtractoDTO,
  type VinculoActualMovimientoDTO,
} from "../../lib/conciliacion";
import { ErrorSuscripcion } from "../../lib/suscripcion";
import { confirmarAporteEnTransaccion } from "../suscripcion";
import type {
  ActorConciliacion,
  EntradaConciliarMovimiento,
  EntradaMarcarGastoBancario,
  MovimientoBancarioDb,
  RepositorioConciliacion,
} from "./types";

export interface DependenciasServicioConciliacion {
  repositorio: RepositorioConciliacion;
  ahora?: () => Date;
}

function exigirOperadorBackoffice(actor: ActorConciliacion | null | undefined): ActorConciliacion {
  if (!actor) {
    throw new ErrorConciliacion(
      "Debes iniciar sesión para acceder a conciliación bancaria.",
      "NO_AUTENTICADO",
      401,
    );
  }
  if (actor.requiereCambioClave) {
    throw new ErrorConciliacion(
      "Cambia tu contraseña temporal antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  if (debeConfigurarSegundoFactor(actor)) {
    throw new ErrorConciliacion(
      "Configura primero la verificación en dos pasos antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  if (!puede(actor, "portal:backoffice") || (actor.rol !== "ADMIN" && actor.rol !== "BACKOFFICE")) {
    throw new ErrorConciliacion(
      "Solo Administración y Backoffice pueden acceder a la conciliación bancaria.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function sanitizarNombreArchivo(nombre: string): string {
  const base = path
    .basename(nombre || "extracto")
    .replace(/[\x00-\x1f\x7f"\\]/g, "")
    .trim();
  return (base || "extracto").slice(0, 120);
}

function construirVinculoActual(mov: MovimientoBancarioDb): VinculoActualMovimientoDTO | null {
  if (mov.estadoConciliacion === "GASTO_BANCARIO") {
    const etq = ETIQUETA_CATEGORIA_GASTO[mov.categoriaGasto ?? ""] ?? "Gasto bancario";
    return {
      tipo: "GASTO_BANCARIO",
      entidadId: null,
      etiqueta: `Gasto bancario · ${etq}`,
      detalle: mov.notaConciliacion,
    };
  }
  if (mov.aporte) {
    return {
      tipo: "APORTE",
      entidadId: mov.aporte.id,
      etiqueta: `Aporte · ${mov.aporte.suscripcion.participe.nombre}`,
      detalle: `${mov.aporte.suscripcion.participe.documentoEnmascarado} · ${formatearFechaCortaConciliacion(mov.aporte.fecha)}`,
    };
  }
  if (mov.abono) {
    const tipoEtq =
      mov.abono.tipo === "INTERES"
        ? "interés"
        : mov.abono.tipo === "CAPITAL"
          ? "capital"
          : "dividendo";
    return {
      tipo: "ABONO",
      entidadId: mov.abono.id,
      etiqueta: `Abono (${tipoEtq}) · ${mov.abono.suscripcion.participe.nombre}`,
      detalle: `${mov.abono.suscripcion.participe.documentoEnmascarado} · Estado ${mov.abono.estado.toLowerCase()}`,
    };
  }
  if (mov.cuotaProyecto) {
    return {
      tipo: "CUOTA_PROYECTO",
      entidadId: mov.cuotaProyecto.id,
      etiqueta: `Cuota ${mov.cuotaProyecto.numero} · ${mov.cuotaProyecto.operacion.nombre}`,
      detalle: `Vence ${formatearFechaCortaConciliacion(mov.cuotaProyecto.fechaVencimiento)} · Estado ${mov.cuotaProyecto.estado.toLowerCase()}`,
    };
  }
  return null;
}

function esErrorUnicoPrisma(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export function crearServicioConciliacion(deps: DependenciasServicioConciliacion) {
  const ahora = () => (deps.ahora ? deps.ahora() : new Date());

  async function listarPanelConciliacion(
    actorCrudo: ActorConciliacion | null | undefined,
    filtros?: {
      fondoId?: string;
      cuentaId?: string;
      estado?: "TODOS" | EstadoConciliacionMovimiento;
    },
  ): Promise<PanelConciliacionDTO> {
    const actor = exigirOperadorBackoffice(actorCrudo);

    const fondosIdsFiltroRol =
      actor.rol === "ADMIN"
        ? undefined
        : actor.asignaciones
            .filter((a) => a.rol === "BACKOFFICE" || a.rol === "ADMIN")
            .map((a) => a.fondoId);

    const fondoSolicitado = filtros?.fondoId?.trim() || null;
    const cuentaSolicitada = filtros?.cuentaId?.trim() || null;
    const estadoFiltro = filtros?.estado ?? "TODOS";

    if (fondoSolicitado && !puede(actor, "fondo:ver", fondoSolicitado)) {
      throw new ErrorConciliacion(
        "No tienes permiso para consultar la conciliación de este fondo.",
        "SIN_PERMISO",
        403,
      );
    }

    if (cuentaSolicitada) {
      const cuentaVerif = await deps.repositorio.buscarCuentaPorId(cuentaSolicitada);
      if (!cuentaVerif) {
        throw new ErrorConciliacion(
          "No encontramos la cuenta bancaria seleccionada.",
          "CUENTA_NO_ENCONTRADA",
          404,
        );
      }
      if (!puede(actor, "fondo:ver", cuentaVerif.fondoId)) {
        throw new ErrorConciliacion(
          "No tienes permiso para consultar movimientos de esta cuenta.",
          "SIN_PERMISO",
          403,
        );
      }
    }

    const fondosDb = await deps.repositorio.listarFondosPermitidos(fondosIdsFiltroRol);
    const fondosIds = fondosDb.map((f) => f.id);

    const [cuentasDb, movimientosDb, aportesDb, solicitudesDb, abonosDb, cuotasDb] =
      await Promise.all([
        deps.repositorio.listarCuentasPorFondos(fondosIds),
        deps.repositorio.listarMovimientosPorFondos(fondosIds),
        deps.repositorio.listarAportesNoVinculados(fondosIds),
        deps.repositorio.listarSolicitudesPendientesAporte(fondosIds),
        deps.repositorio.listarAbonosNoVinculados(fondosIds),
        deps.repositorio.listarCuotasNoVinculadas(fondosIds),
      ]);

    const ultimasCargas = await deps.repositorio.obtenerUltimasCargasPorCuenta(
      cuentasDb.map((c) => c.id),
    );

    const fondoSeleccionadoId = fondoSolicitado
      ? fondosDb.some((f) => f.id === fondoSolicitado)
        ? fondoSolicitado
        : null
      : cuentaSolicitada
        ? (cuentasDb.find((c) => c.id === cuentaSolicitada)?.fondoId ?? null)
        : null;

    const cuentaSeleccionadaId = cuentaSolicitada
      ? cuentasDb.some(
          (c) =>
            c.id === cuentaSolicitada &&
            (!fondoSeleccionadoId || c.fondoId === fondoSeleccionadoId),
        )
        ? cuentaSolicitada
        : null
      : null;

    // Contadores por fondo y por cuenta (siempre sobre el total real, sin ocultar pendientes por filtro de estado).
    const conteoFondo = new Map<
      string,
      { total: number; pendientes: number; conciliados: number; gastos: number }
    >();
    const conteoCuenta = new Map<
      string,
      { total: number; pendientes: number; conciliados: number; gastos: number }
    >();

    for (const f of fondosDb) {
      conteoFondo.set(f.id, { total: 0, pendientes: 0, conciliados: 0, gastos: 0 });
    }
    for (const c of cuentasDb) {
      conteoCuenta.set(c.id, { total: 0, pendientes: 0, conciliados: 0, gastos: 0 });
    }

    for (const mov of movimientosDb) {
      const fStat = conteoFondo.get(mov.cuenta.fondoId);
      const cStat = conteoCuenta.get(mov.cuentaId);
      if (fStat) fStat.total += 1;
      if (cStat) cStat.total += 1;
      if (mov.estadoConciliacion === "PENDIENTE") {
        if (fStat) fStat.pendientes += 1;
        if (cStat) cStat.pendientes += 1;
      } else if (mov.estadoConciliacion === "CONCILIADO") {
        if (fStat) fStat.conciliados += 1;
        if (cStat) cStat.conciliados += 1;
      } else {
        if (fStat) fStat.gastos += 1;
        if (cStat) cStat.gastos += 1;
      }
    }

    const fondos: FondoConciliacionDTO[] = fondosDb.map((f) => {
      const st = conteoFondo.get(f.id) ?? { total: 0, pendientes: 0, conciliados: 0, gastos: 0 };
      return {
        id: f.id,
        codigo: f.codigo,
        nombre: f.nombre,
        moneda: f.moneda,
        totalMovimientos: st.total,
        pendientes: st.pendientes,
        conciliados: st.conciliados,
        gastosBancarios: st.gastos,
      };
    });

    const cuentas: CuentaConciliacionDTO[] = cuentasDb.map((c) => {
      const st = conteoCuenta.get(c.id) ?? { total: 0, pendientes: 0, conciliados: 0, gastos: 0 };
      return {
        id: c.id,
        fondoId: c.fondoId,
        fondoCodigo: c.fondo.codigo,
        fondoNombre: c.fondo.nombre,
        banco: c.banco,
        moneda: c.moneda,
        numeroEnmascarado: c.numeroEnmascarado,
        totalMovimientos: st.total,
        pendientes: st.pendientes,
        conciliados: st.conciliados,
        gastosBancarios: st.gastos,
        ultimoExtractoCargadoEnIso: ultimasCargas[c.id] ?? null,
      };
    });

    // Motor de sugerencias sobre todos los pendientes permitidos (garantiza asignación 1-a-1 coherente).
    const { sugerencias, diferencias } = generarSugerenciasConciliacion({
      movimientos: movimientosDb.map((m) => ({
        id: m.id,
        fondoId: m.cuenta.fondoId,
        cuentaId: m.cuentaId,
        fecha: m.fecha,
        descripcion: m.descripcion,
        referenciaBanco: m.referenciaBanco,
        monto: m.monto,
        moneda: m.moneda,
        estadoConciliacion: m.estadoConciliacion,
      })),
      aportes: aportesDb.map((a) => ({
        id: a.id,
        fondoId: a.fondoId,
        moneda: a.moneda,
        fecha: a.fecha,
        monto: a.monto,
        titularNombre: a.titularNombre,
        documentoEnmascarado: a.documentoEnmascarado,
        suscripcionCodigoCorto: a.suscripcionId.slice(-8),
      })),
      solicitudes: solicitudesDb.map((s) => ({
        id: s.id,
        fondoId: s.fondoId,
        cuentaDestinoFondoId: s.cuentaDestinoFondoId,
        moneda: s.moneda,
        fecha: s.fecha,
        monto: s.monto,
        codigoReferenciaAporte: s.codigoReferenciaAporte,
        titularNombre: s.titularNombre,
        documentoEnmascarado: s.documentoEnmascarado,
      })),
      abonos: abonosDb.map((ab) => ({
        id: ab.id,
        fondoId: ab.fondoId,
        moneda: ab.moneda,
        fechaReferencia: ab.fechaPagada ?? ab.fechaProgramada,
        monto: ab.monto,
        tipo: ab.tipo,
        estado: ab.estado,
        titularNombre: ab.titularNombre,
        documentoEnmascarado: ab.documentoEnmascarado,
        suscripcionCodigoCorto: ab.suscripcionId.slice(-8),
      })),
      cuotas: cuotasDb.map((q) => ({
        id: q.id,
        fondoId: q.fondoId,
        moneda: q.moneda,
        operacionNombre: q.operacionNombre,
        originadorRazonSocial: q.originadorRazonSocial,
        originadorRuc: q.originadorRuc,
        numeroCuota: q.numero,
        fechaVencimiento: q.fechaVencimiento,
        montoEsperado: q.capital.plus(q.interes),
        referenciaPago: q.referenciaPago,
        estado: q.estado,
      })),
    });

    const movimientosEnAlcance = movimientosDb.filter((m) => {
      if (fondoSeleccionadoId && m.cuenta.fondoId !== fondoSeleccionadoId) return false;
      if (cuentaSeleccionadaId && m.cuentaId !== cuentaSeleccionadaId) return false;
      return true;
    });

    const conciliadosAlcance = movimientosEnAlcance.filter(
      (m) => m.estadoConciliacion === "CONCILIADO",
    ).length;
    const gastosAlcance = movimientosEnAlcance.filter(
      (m) => m.estadoConciliacion === "GASTO_BANCARIO",
    ).length;
    const pendientesAlcance = movimientosEnAlcance.filter(
      (m) => m.estadoConciliacion === "PENDIENTE",
    ).length;

    const cuentasEnAlcance = cuentas.filter((c) => {
      if (fondoSeleccionadoId && c.fondoId !== fondoSeleccionadoId) return false;
      if (cuentaSeleccionadaId && c.id !== cuentaSeleccionadaId) return false;
      return true;
    });

    let ultimoExtractoAlcance: string | null = null;
    for (const c of cuentasEnAlcance) {
      if (
        c.ultimoExtractoCargadoEnIso &&
        (!ultimoExtractoAlcance || c.ultimoExtractoCargadoEnIso > ultimoExtractoAlcance)
      ) {
        ultimoExtractoAlcance = c.ultimoExtractoCargadoEnIso;
      }
    }

    const movimientosFiltrados =
      estadoFiltro === "TODOS"
        ? movimientosEnAlcance
        : movimientosEnAlcance.filter((m) => m.estadoConciliacion === estadoFiltro);

    const movimientos: MovimientoConciliacionDTO[] = movimientosFiltrados.map((m) => ({
      id: m.id,
      fondoId: m.cuenta.fondoId,
      fondoCodigo: m.cuenta.fondo.codigo,
      fondoNombre: m.cuenta.fondo.nombre,
      cuentaId: m.cuentaId,
      cuentaBanco: m.cuenta.banco,
      cuentaNumeroEnmascarado: m.cuenta.numeroEnmascarado,
      fechaIso: m.fecha.toISOString(),
      descripcion: m.descripcion,
      referenciaBanco: m.referenciaBanco,
      monto: m.monto.toFixed(2),
      moneda: m.moneda,
      estadoConciliacion: m.estadoConciliacion,
      categoriaGasto: m.categoriaGasto,
      notaConciliacion: m.notaConciliacion,
      conciliadoPorCorreo: m.conciliadoPorCorreo,
      conciliadoEnIso: m.conciliadoEn ? m.conciliadoEn.toISOString() : null,
      vinculoActual: construirVinculoActual(m),
      sugerencia: sugerencias.get(m.id) ?? null,
      diferenciaDetectada: diferencias.get(m.id) ?? null,
    }));

    const candidatosPorFondo: Record<string, OpcionCandidatoDTO[]> = {};
    for (const f of fondosDb) {
      candidatosPorFondo[f.id] = [];
    }

    for (const s of solicitudesDb) {
      candidatosPorFondo[s.fondoId]?.push({
        tipo: "SOLICITUD_SUSCRIPCION",
        entidadId: s.id,
        fondoId: s.fondoId,
        moneda: s.moneda,
        monto: s.monto.toFixed(2),
        fechaIso: s.fecha.toISOString(),
        etiqueta: `${s.titularNombre} · ${s.codigoReferenciaAporte}`,
        detalle: `${formatearMontoConciliacion(s.monto, s.moneda)} · ${s.documentoEnmascarado} · ${formatearFechaCortaConciliacion(s.fecha)}`,
        signoEsperado: "POSITIVO",
      });
    }

    for (const a of aportesDb) {
      candidatosPorFondo[a.fondoId]?.push({
        tipo: "APORTE",
        entidadId: a.id,
        fondoId: a.fondoId,
        moneda: a.moneda,
        monto: a.monto.toFixed(2),
        fechaIso: a.fecha.toISOString(),
        etiqueta: `Aporte · ${a.titularNombre}`,
        detalle: `${formatearMontoConciliacion(a.monto, a.moneda)} · ${a.documentoEnmascarado} · ${formatearFechaCortaConciliacion(a.fecha)}`,
        signoEsperado: "POSITIVO",
      });
    }

    for (const q of cuotasDb) {
      const montoCuota = q.capital.plus(q.interes);
      candidatosPorFondo[q.fondoId]?.push({
        tipo: "CUOTA_PROYECTO",
        entidadId: q.id,
        fondoId: q.fondoId,
        moneda: q.moneda,
        monto: montoCuota.toFixed(2),
        fechaIso: q.fechaVencimiento.toISOString(),
        etiqueta: `Cuota ${q.numero} · ${q.operacionNombre}`,
        detalle: `${formatearMontoConciliacion(montoCuota, q.moneda)} · Vence ${formatearFechaCortaConciliacion(q.fechaVencimiento)} · ${q.estado.toLowerCase()}`,
        signoEsperado: "POSITIVO",
      });
    }

    for (const ab of abonosDb) {
      const tipoEtq =
        ab.tipo === "INTERES" ? "interés" : ab.tipo === "CAPITAL" ? "capital" : "dividendo";
      candidatosPorFondo[ab.fondoId]?.push({
        tipo: "ABONO",
        entidadId: ab.id,
        fondoId: ab.fondoId,
        moneda: ab.moneda,
        monto: ab.monto.toFixed(2),
        fechaIso: (ab.fechaPagada ?? ab.fechaProgramada).toISOString(),
        etiqueta: `Abono (${tipoEtq}) · ${ab.titularNombre}`,
        detalle: `${formatearMontoConciliacion(ab.monto, ab.moneda)} · ${ab.documentoEnmascarado} · Estado ${ab.estado.toLowerCase()}`,
        signoEsperado: "NEGATIVO",
      });
    }

    const puedeAdministrarFondoActivo = fondoSeleccionadoId
      ? puede(actor, "fondo:administrar", fondoSeleccionadoId)
      : fondosDb.some((f) => puede(actor, "fondo:administrar", f.id));

    return {
      fondos,
      cuentas,
      fondoSeleccionadoId,
      cuentaSeleccionadaId,
      estadoFiltro,
      resumen: {
        totalMovimientos: movimientosEnAlcance.length,
        conciliados: conciliadosAlcance,
        gastosBancarios: gastosAlcance,
        resueltos: conciliadosAlcance + gastosAlcance,
        pendientes: pendientesAlcance,
        ultimoExtractoCargadoEnIso: ultimoExtractoAlcance,
      },
      movimientos,
      candidatosPorFondo,
      puedeAdministrarFondoActivo,
    };
  }

  async function cargarExtractoCuenta(
    actorCrudo: ActorConciliacion | null | undefined,
    entrada: {
      cuentaId: string;
      nombreArchivo: string;
      buffer: Buffer;
      mimeType?: string | null;
      ipAddress?: string | null;
    },
  ): Promise<ResultadoCargaExtractoDTO> {
    const actor = exigirOperadorBackoffice(actorCrudo);
    const cuentaId = entrada.cuentaId.trim();
    if (!cuentaId) {
      throw new ErrorConciliacion(
        "Selecciona una cuenta bancaria destino.",
        "CUENTA_REQUERIDA",
        400,
        "cuentaId",
      );
    }

    const cuenta = await deps.repositorio.buscarCuentaPorId(cuentaId);
    if (!cuenta) {
      throw new ErrorConciliacion(
        "No encontramos la cuenta bancaria seleccionada.",
        "CUENTA_NO_ENCONTRADA",
        404,
      );
    }

    if (!puede(actor, "fondo:administrar", cuenta.fondoId)) {
      throw new ErrorConciliacion(
        "No tienes permiso para cargar extractos en este fondo.",
        "SIN_PERMISO",
        403,
      );
    }

    let resultadoLectura;
    try {
      resultadoLectura = await leerExtractoInterbank({
        cuentaId: cuenta.id,
        monedaCuenta: cuenta.moneda,
        nombreArchivo: entrada.nombreArchivo,
        mimeType: entrada.mimeType,
        buffer: entrada.buffer,
      });
    } catch (error) {
      if (error instanceof ErrorLectorExtracto) {
        throw new ErrorConciliacion(error.message, error.codigo, 400, "archivo");
      }
      throw error;
    }

    const nombreSeguro = sanitizarNombreArchivo(entrada.nombreArchivo);

    return deps.repositorio.enTransaccion(async (tx) => {
      const archivoYaCargado = await tx.existeExtractoConHash(
        cuenta.id,
        resultadoLectura.hashArchivoSha256,
      );

      const insertados = await tx.insertarMovimientosSinDuplicar(
        resultadoLectura.movimientos.map((mov) => ({
          cuentaId: cuenta.id,
          fecha: mov.fecha,
          descripcion: mov.descripcion,
          referenciaBanco: mov.referenciaBanco,
          claveDeduplicacion: mov.claveDeduplicacion,
          monto: mov.monto,
          moneda: mov.moneda,
        })),
      );

      const duplicadosOmitidos = resultadoLectura.totalFilasLeidas - insertados;

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "EXTRACTO_BANCARIO_CARGADO",
        entityType: "cuenta_bancaria_fondo",
        entityId: cuenta.id,
        metadata: {
          fondoId: cuenta.fondoId,
          cuentaId: cuenta.id,
          banco: cuenta.banco,
          moneda: cuenta.moneda,
          formato: resultadoLectura.formato,
          nombreArchivo: nombreSeguro,
          hashArchivoSha256: resultadoLectura.hashArchivoSha256,
          archivoYaCargado,
          totalLeidos: resultadoLectura.totalFilasLeidas,
          insertados,
          duplicadosOmitidos,
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      return {
        cuentaId: cuenta.id,
        fondoId: cuenta.fondoId,
        formato: resultadoLectura.formato,
        nombreArchivo: nombreSeguro,
        hashArchivoSha256: resultadoLectura.hashArchivoSha256,
        archivoYaCargado,
        totalLeidos: resultadoLectura.totalFilasLeidas,
        insertados,
        duplicadosOmitidos,
      };
    });
  }

  async function confirmarOCorregirConciliacion(
    actorCrudo: ActorConciliacion | null | undefined,
    entrada: EntradaConciliarMovimiento,
  ) {
    const actor = exigirOperadorBackoffice(actorCrudo);
    const movimientoId = entrada.movimientoId.trim();
    const entidadId = entrada.entidadId.trim();
    const notaConciliacion = limpiarNotaConciliacion(entrada.nota);

    if (!movimientoId || !entidadId) {
      throw new ErrorConciliacion(
        "Selecciona el movimiento y el registro destino para conciliar.",
        "DATOS_INCOMPLETOS",
        400,
      );
    }

    const momento = ahora();

    try {
      return await deps.repositorio.enTransaccion(async (tx) => {
        const mov = await tx.buscarMovimientoPorId(movimientoId);
        if (!mov) {
          throw new ErrorConciliacion(
            "No encontramos el movimiento bancario indicado.",
            "MOVIMIENTO_NO_ENCONTRADO",
            404,
          );
        }

        if (!puede(actor, "fondo:administrar", mov.cuenta.fondoId)) {
          throw new ErrorConciliacion(
            "No tienes permiso para conciliar movimientos de este fondo.",
            "SIN_PERMISO",
            403,
          );
        }

        if (
          mov.estadoConciliacion !== "PENDIENTE" ||
          mov.aporteId !== null ||
          mov.abonoId !== null ||
          mov.cuotaProyectoId !== null
        ) {
          throw new ErrorConciliacion(
            "Este movimiento ya fue conciliado o registrado como gasto bancario.",
            "MOVIMIENTO_YA_CONCILIADO",
            409,
          );
        }

        let aporteId: string | null = null;
        let abonoId: string | null = null;
        let cuotaProyectoId: string | null = null;
        let suscripcionCreadaId: string | null = null;

        if (entrada.tipoVinculo === "APORTE") {
          if (!mov.monto.isPositive()) {
            throw new ErrorConciliacion(
              "Un aporte debe vincularse a un ingreso bancario positivo.",
              "SIGNO_INCOMPATIBLE",
              400,
            );
          }
          const aporte = await tx.buscarAporteParaConciliar(entidadId);
          if (!aporte) {
            throw new ErrorConciliacion(
              "No se encontró el aporte seleccionado.",
              "NO_ENCONTRADO",
              404,
            );
          }
          if (aporte.fondoId !== mov.cuenta.fondoId || aporte.moneda !== mov.moneda) {
            throw new ErrorConciliacion(
              "El aporte debe pertenecer al mismo fondo y moneda del movimiento bancario.",
              "FONDO_O_MONEDA_DIFERENTE",
              409,
            );
          }
          if (aporte.yaVinculado) {
            throw new ErrorConciliacion(
              "El aporte seleccionado ya está vinculado a otro movimiento bancario.",
              "CANDIDATO_YA_VINCULADO",
              409,
            );
          }
          if (!mov.monto.toDecimalPlaces(2).eq(aporte.monto.toDecimalPlaces(2))) {
            throw new ErrorConciliacion(
              "El monto del movimiento no coincide exactamente con el aporte. Queda como diferencia para revisión manual.",
              "MONTO_DIFERENTE",
              409,
            );
          }
          aporteId = aporte.id;
        } else if (entrada.tipoVinculo === "SOLICITUD_SUSCRIPCION") {
          if (!mov.monto.isPositive()) {
            throw new ErrorConciliacion(
              "Una solicitud de suscripción debe vincularse a un ingreso bancario positivo.",
              "SIGNO_INCOMPATIBLE",
              400,
            );
          }
          const solicitud = await tx.buscarSolicitudParaConciliar(entidadId);
          if (!solicitud) {
            throw new ErrorConciliacion(
              "No se encontró la solicitud de suscripción seleccionada.",
              "NO_ENCONTRADO",
              404,
            );
          }
          if (solicitud.fondoId !== mov.cuenta.fondoId || solicitud.moneda !== mov.moneda) {
            throw new ErrorConciliacion(
              "La solicitud debe pertenecer al mismo fondo y moneda del movimiento bancario.",
              "FONDO_O_MONEDA_DIFERENTE",
              409,
            );
          }
          if (!mov.monto.toDecimalPlaces(2).eq(solicitud.monto.toDecimalPlaces(2))) {
            throw new ErrorConciliacion(
              "El monto del movimiento no coincide exactamente con la solicitud. Queda como diferencia para revisión manual.",
              "MONTO_DIFERENTE",
              409,
            );
          }

          // Reutiliza la confirmación atómica oficial de src/server/suscripcion.
          let confirmada;
          try {
            confirmada = await confirmarAporteEnTransaccion(tx.suscripcionTx, actor, solicitud.id, {
              fechaAporte: mov.fecha.toISOString().slice(0, 10),
              observacion: notaConciliacion ?? "Confirmado por conciliación bancaria.",
              ipAddress: entrada.ipAddress ?? null,
              momento,
            });
          } catch (error) {
            if (error instanceof ErrorSuscripcion) {
              throw new ErrorConciliacion(error.message, error.codigo, error.status);
            }
            throw error;
          }
          aporteId = confirmada.aporteId;
          suscripcionCreadaId = confirmada.suscripcionId;
        } else if (entrada.tipoVinculo === "ABONO") {
          if (!mov.monto.isNegative()) {
            throw new ErrorConciliacion(
              "Un abono a partícipe debe vincularse a una salida bancaria negativa.",
              "SIGNO_INCOMPATIBLE",
              400,
            );
          }
          const abono = await tx.buscarAbonoParaConciliar(entidadId);
          if (!abono) {
            throw new ErrorConciliacion(
              "No se encontró el abono seleccionado.",
              "NO_ENCONTRADO",
              404,
            );
          }
          if (abono.fondoId !== mov.cuenta.fondoId || abono.moneda !== mov.moneda) {
            throw new ErrorConciliacion(
              "El abono debe pertenecer al mismo fondo y moneda del movimiento bancario.",
              "FONDO_O_MONEDA_DIFERENTE",
              409,
            );
          }
          if (abono.estado === "ANULADO") {
            throw new ErrorConciliacion(
              "No es posible vincular un abono anulado.",
              "ESTADO_INVALIDO",
              409,
            );
          }
          if (abono.yaVinculado) {
            throw new ErrorConciliacion(
              "El abono seleccionado ya está vinculado a otro movimiento bancario.",
              "CANDIDATO_YA_VINCULADO",
              409,
            );
          }
          if (!mov.monto.abs().toDecimalPlaces(2).eq(abono.monto.toDecimalPlaces(2))) {
            throw new ErrorConciliacion(
              "El monto del movimiento no coincide exactamente con el abono. Queda como diferencia para revisión manual.",
              "MONTO_DIFERENTE",
              409,
            );
          }
          // Decisión del coordinador: vincular sin modificar Abono.estado.
          abonoId = abono.id;
        } else if (entrada.tipoVinculo === "CUOTA_PROYECTO") {
          if (!mov.monto.isPositive()) {
            throw new ErrorConciliacion(
              "Una cuota de proyecto debe vincularse a un ingreso bancario positivo.",
              "SIGNO_INCOMPATIBLE",
              400,
            );
          }
          const cuota = await tx.buscarCuotaParaConciliar(entidadId);
          if (!cuota) {
            throw new ErrorConciliacion(
              "No se encontró la cuota de proyecto seleccionada.",
              "NO_ENCONTRADO",
              404,
            );
          }
          if (cuota.fondoId !== mov.cuenta.fondoId || cuota.moneda !== mov.moneda) {
            throw new ErrorConciliacion(
              "La cuota de proyecto debe pertenecer al mismo fondo y moneda del movimiento.",
              "FONDO_O_MONEDA_DIFERENTE",
              409,
            );
          }
          if (cuota.yaVinculado) {
            throw new ErrorConciliacion(
              "La cuota de proyecto seleccionada ya está vinculada a otro movimiento.",
              "CANDIDATO_YA_VINCULADO",
              409,
            );
          }
          const montoEsperado = cuota.capital.plus(cuota.interes).toDecimalPlaces(2);
          if (!mov.monto.toDecimalPlaces(2).eq(montoEsperado)) {
            throw new ErrorConciliacion(
              "El monto del movimiento no coincide exactamente con la cuota (capital más interés). Queda como diferencia para revisión manual.",
              "MONTO_DIFERENTE",
              409,
            );
          }
          if (cuota.estado !== "PAGADA") {
            await tx.marcarCuotaPagada({
              cuotaId: cuota.id,
              pagadoEn: mov.fecha,
              montoPagado: mov.monto.abs().toDecimalPlaces(2),
              referenciaPago:
                cuota.referenciaPago ?? mov.referenciaBanco ?? mov.descripcion.slice(0, 120),
              registradoPorId: actor.id,
              registradoPorCorreo: actor.email ?? null,
            });
          }
          cuotaProyectoId = cuota.id;
        } else {
          throw new ErrorConciliacion(
            "Tipo de vínculo de conciliación no válido.",
            "TIPO_INVALIDO",
            400,
          );
        }

        const actualizado = await tx.marcarMovimientoConciliado({
          movimientoId: mov.id,
          aporteId,
          abonoId,
          cuotaProyectoId,
          notaConciliacion,
          conciliadoPorId: actor.id,
          conciliadoPorCorreo: actor.email ?? null,
          conciliadoEn: momento,
        });

        if (!actualizado) {
          throw new ErrorConciliacion(
            "El movimiento fue conciliado por otra operación concurrente.",
            "CONFLICTO_CONCURRENCIA",
            409,
          );
        }

        await tx.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: entrada.esCorreccionManual ? "MOVIMIENTO_CORREGIDO" : "MOVIMIENTO_CONCILIADO",
          entityType: "movimiento_bancario",
          entityId: mov.id,
          metadata: {
            fondoId: mov.cuenta.fondoId,
            cuentaId: mov.cuentaId,
            tipoVinculo: entrada.tipoVinculo,
            entidadId,
            aporteId,
            abonoId,
            cuotaProyectoId,
            suscripcionCreadaId,
            moneda: mov.moneda,
            monto: mov.monto.toFixed(2),
            esCorreccionManual: Boolean(entrada.esCorreccionManual),
            tieneNota: Boolean(notaConciliacion),
          },
          ipAddress: entrada.ipAddress ?? null,
        });

        return {
          movimientoId: mov.id,
          estadoConciliacion: "CONCILIADO" as const,
          tipoVinculo: entrada.tipoVinculo,
          aporteId,
          abonoId,
          cuotaProyectoId,
          suscripcionCreadaId,
        };
      });
    } catch (error) {
      if (esErrorUnicoPrisma(error)) {
        throw new ErrorConciliacion(
          "El movimiento o el registro seleccionado ya fue conciliado en otra operación.",
          "CONFLICTO_CONCURRENCIA",
          409,
        );
      }
      throw error;
    }
  }

  async function marcarGastoBancario(
    actorCrudo: ActorConciliacion | null | undefined,
    entrada: EntradaMarcarGastoBancario,
  ) {
    const actor = exigirOperadorBackoffice(actorCrudo);
    const movimientoId = entrada.movimientoId.trim();
    const categoriaCruda =
      typeof entrada.categoriaGasto === "string" ? entrada.categoriaGasto.trim().toUpperCase() : "";

    if (!movimientoId) {
      throw new ErrorConciliacion("Movimiento no válido.", "MOVIMIENTO_NO_ENCONTRADO", 400);
    }
    if (!CODIGOS_CATEGORIA_GASTO.has(categoriaCruda)) {
      throw new ErrorConciliacion(
        "Selecciona una categoría válida de gasto bancario.",
        "CATEGORIA_INVALIDA",
        400,
        "categoriaGasto",
      );
    }
    const categoriaGasto = categoriaCruda as CategoriaGastoBancario;
    const notaConciliacion = limpiarNotaConciliacion(entrada.nota);
    const momento = ahora();

    return deps.repositorio.enTransaccion(async (tx) => {
      const mov = await tx.buscarMovimientoPorId(movimientoId);
      if (!mov) {
        throw new ErrorConciliacion(
          "No encontramos el movimiento bancario indicado.",
          "MOVIMIENTO_NO_ENCONTRADO",
          404,
        );
      }
      if (!puede(actor, "fondo:administrar", mov.cuenta.fondoId)) {
        throw new ErrorConciliacion(
          "No tienes permiso para clasificar movimientos en este fondo.",
          "SIN_PERMISO",
          403,
        );
      }
      if (!mov.monto.isNegative()) {
        throw new ErrorConciliacion(
          "Solo los cargos bancarios (montos negativos) pueden marcarse como gasto bancario.",
          "SIGNO_INCOMPATIBLE",
          400,
        );
      }
      if (
        mov.estadoConciliacion !== "PENDIENTE" ||
        mov.aporteId !== null ||
        mov.abonoId !== null ||
        mov.cuotaProyectoId !== null
      ) {
        throw new ErrorConciliacion(
          "Este movimiento ya fue conciliado o registrado como gasto bancario.",
          "MOVIMIENTO_YA_CONCILIADO",
          409,
        );
      }

      const ok = await tx.marcarMovimientoGastoBancario({
        movimientoId: mov.id,
        categoriaGasto,
        notaConciliacion,
        conciliadoPorId: actor.id,
        conciliadoPorCorreo: actor.email ?? null,
        conciliadoEn: momento,
      });

      if (!ok) {
        throw new ErrorConciliacion(
          "El movimiento ya fue actualizado por otra operación concurrente.",
          "CONFLICTO_CONCURRENCIA",
          409,
        );
      }

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "MOVIMIENTO_GASTO_BANCARIO",
        entityType: "movimiento_bancario",
        entityId: mov.id,
        metadata: {
          fondoId: mov.cuenta.fondoId,
          cuentaId: mov.cuentaId,
          categoriaGasto,
          moneda: mov.moneda,
          monto: mov.monto.toFixed(2),
          tieneNota: Boolean(notaConciliacion),
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      return {
        movimientoId: mov.id,
        estadoConciliacion: "GASTO_BANCARIO" as const,
        categoriaGasto,
      };
    });
  }

  return {
    listarPanelConciliacion,
    cargarExtractoCuenta,
    confirmarOCorregirConciliacion,
    marcarGastoBancario,
  };
}
