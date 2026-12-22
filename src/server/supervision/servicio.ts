import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { UsuarioAcceso } from "../../lib/acceso";
import {
  ErrorSupervision,
  LTV_ALERTA_DEFECTO,
  LTV_TOPE_DEFECTO,
  type MonedaSupervision,
  type SeveridadAlertaCodigo,
  calcularDiasAtrasoCuota,
  calcularLtv,
  calcularResumenFondo,
  diferenciaDiasCalendario,
  esProyectoSupervisado,
  estadoEfectivoCuota,
  evaluarAlertasProyecto,
  fechaHoyLimaUtc,
  obtenerFondosSupervisionPermitidos,
  planificarSincronizacionAlertas,
  puedeAccederModuloSupervision,
  puedeEditarUmbralesLtvFondo,
  puedeOperarSupervisionFondo,
  puedeVerSupervisionFondo,
  redondearMonto,
  saldoCapitalProyecto,
  tasacionVigenteTotal,
  validarComentarioSupervision,
  validarGarantia,
  validarNuevaCuota,
  validarNuevoReporteOriginador,
  validarPagoCuota,
  validarRevisionReporte,
  validarUmbralesLtv,
} from "../../lib/supervision";
import {
  calcularSha256,
  normalizarCodigoDocumento,
  validarArchivoDocumento,
  validarSegmentoClave,
} from "../documentos/validacion";
import type {
  AlertaSupervisionDTO,
  BitacoraSupervisionItemDTO,
  ComentarioSupervisionDTO,
  ConfiguracionLtvDTO,
  CuotaProyectoDTO,
  DependenciasSupervision,
  EntradaActualizarUmbralesLtv,
  EntradaCrearComentario,
  EntradaCrearCuota,
  EntradaGarantia,
  EntradaMarcarAlertaAtendida,
  EntradaRegistrarPagoCuota,
  EntradaRevisarReporte,
  EntradaSubirReporteOriginador,
  FondoResumenSupervisionDTO,
  FondoSupervisionRegistro,
  GarantiaDTO,
  OperacionSupervisionRegistro,
  PanelSupervisionDTO,
  ProyectoResumenSupervisionDTO,
  RegistroAuditoriaSupervision,
  ReporteOriginadorDTO,
  ResultadoDescargaReporte,
  ResumenFinancieroFondoDTO,
  VistaProyectoSupervisionDTO,
} from "./types";

function exigirUsuarioAutenticado(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorSupervision("Inicia sesión para acceder a Supervisión.", "NO_AUTENTICADO", 401);
  }
  return usuario;
}

function exigirAccesoModulo(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  const actor = exigirUsuarioAutenticado(usuario);
  if (!puedeAccederModuloSupervision(actor)) {
    throw new ErrorSupervision(
      "No tienes permiso para acceder al módulo de supervisión.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function exigirVerFondo(usuario: UsuarioAcceso | null | undefined, fondoId: string): UsuarioAcceso {
  const actor = exigirAccesoModulo(usuario);
  if (!puedeVerSupervisionFondo(actor, fondoId)) {
    throw new ErrorSupervision(
      "No tienes permiso para consultar la supervisión de este fondo.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function exigirOperarFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  const actor = exigirAccesoModulo(usuario);
  if (!puedeOperarSupervisionFondo(actor, fondoId)) {
    throw new ErrorSupervision(
      "No tienes permiso para registrar cambios en la supervisión de este fondo.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function exigirAdministrarFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  const actor = exigirAccesoModulo(usuario);
  if (!puedeEditarUmbralesLtvFondo(actor, fondoId)) {
    throw new ErrorSupervision(
      "Solo quienes administran el fondo (Admin o Backoffice asignado) pueden editar los umbrales de LTV.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function resolverConfiguracionLtv(fondo: FondoSupervisionRegistro): ConfiguracionLtvDTO {
  const cfg = fondo.configuracionSupervision;
  return {
    fondoId: fondo.id,
    ltvAlertaPct: cfg ? new Prisma.Decimal(cfg.ltvAlertaPct).toFixed(2) : LTV_ALERTA_DEFECTO,
    ltvTopePct: cfg ? new Prisma.Decimal(cfg.ltvTopePct).toFixed(2) : LTV_TOPE_DEFECTO,
    actualizadoPorCorreo: cfg?.actualizadoPorCorreo ?? null,
    updatedAt: cfg ? cfg.updatedAt.toISOString() : null,
  };
}

function construirClaveAlmacenamientoReporte(
  fondoId: string,
  codigoDocumento: string,
  extension: string,
): string {
  const fondoSeguro = validarSegmentoClave(fondoId, "fondo");
  const codigoSeguro = validarSegmentoClave(codigoDocumento, "documento");
  const extensionSegura = extension.replace(/[^a-z0-9.]/g, "");
  return `documentos/${fondoSeguro}/${codigoSeguro}/${randomUUID()}${extensionSegura}`;
}

function normalizarSeveridad(valor: string): SeveridadAlertaCodigo {
  return valor === "DANGER" ? "DANGER" : "WARNING";
}

function calcularMetricasOperacion(
  op: OperacionSupervisionRegistro,
  cfg: ConfiguracionLtvDTO,
  hoy: Date,
) {
  const montoDesembolsado = new Prisma.Decimal(op.desembolsoMonto ?? op.monto);
  const saldo = saldoCapitalProyecto(
    montoDesembolsado,
    op.cuotasProyecto.map((c) => ({ capital: c.capital, estado: c.estado })),
  );
  const tasacion = tasacionVigenteTotal(op.garantias);
  const ltv = calcularLtv(saldo, tasacion.total, cfg.ltvAlertaPct, cfg.ltvTopePct);

  const cuotasDto: CuotaProyectoDTO[] = [...op.cuotasProyecto]
    .sort((a, b) => a.numero - b.numero)
    .map((c) => {
      const estadoEfectivo = estadoEfectivoCuota(c.fechaVencimiento, c.estado, hoy);
      const diasAtraso = calcularDiasAtrasoCuota(c.fechaVencimiento, c.estado, c.pagadoEn, hoy);
      const total = redondearMonto(
        new Prisma.Decimal(c.capital).plus(new Prisma.Decimal(c.interes)),
      );
      return {
        id: c.id,
        operacionId: c.operacionId,
        numero: c.numero,
        fechaVencimiento: c.fechaVencimiento.toISOString(),
        capital: new Prisma.Decimal(c.capital).toFixed(2),
        interes: new Prisma.Decimal(c.interes).toFixed(2),
        total: total.toFixed(2),
        moneda: c.moneda,
        montoPagado: c.montoPagado !== null ? new Prisma.Decimal(c.montoPagado).toFixed(2) : null,
        pagadoEn: c.pagadoEn ? c.pagadoEn.toISOString() : null,
        referenciaPago: c.referenciaPago,
        estadoGuardado: c.estado,
        estadoEfectivo,
        diasAtraso,
        registradoPorCorreo: c.registradoPorCorreo,
      };
    });

  const cuotasPagadas = cuotasDto.filter((c) => c.estadoEfectivo === "PAGADA").length;
  const cuotasAtrasadas = cuotasDto.filter((c) => c.estadoEfectivo === "ATRASADA").length;
  const maxDiasAtraso = cuotasDto.reduce(
    (max, c) => (c.estadoEfectivo !== "PAGADA" && c.diasAtraso > max ? c.diasAtraso : max),
    0,
  );

  const garantiasDto: GarantiaDTO[] = op.garantias.map((g) => ({
    id: g.id,
    operacionId: g.operacionId,
    tipo: g.tipo,
    titulo: g.titulo,
    detalle: g.detalle,
    moneda: g.moneda,
    valorDeclarado:
      g.valorDeclarado !== null ? new Prisma.Decimal(g.valorDeclarado).toFixed(2) : null,
    tasacionVigente:
      g.tasacionVigente !== null ? new Prisma.Decimal(g.tasacionVigente).toFixed(2) : null,
    fechaTasacion: g.fechaTasacion ? g.fechaTasacion.toISOString() : null,
    venceTasacionEn: g.venceTasacionEn ? g.venceTasacionEn.toISOString() : null,
    vencePolizaORenuevaEn: g.vencePolizaORenuevaEn ? g.vencePolizaORenuevaEn.toISOString() : null,
    estado: g.estado,
    computaEnLtv: g.computaEnLtv,
    actualizadoPorCorreo: g.actualizadoPorCorreo,
    diasParaVencerTasacion: g.venceTasacionEn
      ? diferenciaDiasCalendario(hoy, g.venceTasacionEn)
      : null,
    diasParaVencerPoliza: g.vencePolizaORenuevaEn
      ? diferenciaDiasCalendario(hoy, g.vencePolizaORenuevaEn)
      : null,
  }));

  const reportesDto: ReporteOriginadorDTO[] = [...op.reportesOriginador]
    .sort(
      (a, b) => b.periodo.localeCompare(a.periodo) || b.createdAt.getTime() - a.createdAt.getTime(),
    )
    .map((r) => ({
      id: r.id,
      operacionId: r.operacionId,
      periodo: r.periodo,
      nombre: r.nombre,
      subidoPorNombre: r.subidoPorNombre,
      documentoId: r.documentoId,
      documentoNombreArchivo: r.documento?.nombreArchivo ?? null,
      documentoTamanoBytes: r.documento?.tamanoBytes ?? null,
      documentoVisibleInversionistas: r.documento?.visibleParaInversionistas ?? false,
      estadoRevision: r.estadoRevision,
      observacionRevision: r.observacionRevision,
      revisadoPorCorreo: r.revisadoPorCorreo,
      revisadoEn: r.revisadoEn ? r.revisadoEn.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));

  const comentariosDto: ComentarioSupervisionDTO[] = [...op.comentariosSupervision]
    .sort((a, b) => b.mes.localeCompare(a.mes) || b.createdAt.getTime() - a.createdAt.getTime())
    .map((c) => ({
      id: c.id,
      operacionId: c.operacionId,
      mes: c.mes,
      texto: c.texto,
      avanceObraPct:
        c.avanceObraPct !== null ? new Prisma.Decimal(c.avanceObraPct).toFixed(2) : null,
      unidadesVendidasPct:
        c.unidadesVendidasPct !== null
          ? new Prisma.Decimal(c.unidadesVendidasPct).toFixed(2)
          : null,
      cobranzaVentasPct:
        c.cobranzaVentasPct !== null ? new Prisma.Decimal(c.cobranzaVentasPct).toFixed(2) : null,
      esHechoRelevantePublicable: c.esHechoRelevantePublicable,
      tituloHechoRelevante: c.tituloHechoRelevante,
      autorNombre: c.autorNombre,
      autorCorreo: c.autorCorreo,
      createdAt: c.createdAt.toISOString(),
    }));

  const ultimoAvance = comentariosDto.find((c) => c.avanceObraPct !== null)?.avanceObraPct ?? null;
  const ultimasVentas =
    comentariosDto.find((c) => c.unidadesVendidasPct !== null)?.unidadesVendidasPct ?? null;
  const ultimaCobranza =
    comentariosDto.find((c) => c.cobranzaVentasPct !== null)?.cobranzaVentasPct ?? null;

  const evaluadas = evaluarAlertasProyecto({
    operacionId: op.id,
    estadoOperacion: op.estado,
    fechaInicioSupervision: op.desembolsoFecha ?? op.createdAt,
    cuotas: op.cuotasProyecto,
    garantias: op.garantias,
    reportes: op.reportesOriginador,
    ltv,
    hoy,
  });

  // Fusionar evaluadas en tiempo real con estado persistido (respeta ATENDIDA).
  const mapaPersistidas = new Map(op.alertasSupervision.map((a) => [a.claveUnica, a]));
  const alertasDto: AlertaSupervisionDTO[] = [];
  const vistas = new Set<string>();

  for (const ev of evaluadas) {
    vistas.add(ev.claveUnica);
    const previa = mapaPersistidas.get(ev.claveUnica);
    alertasDto.push({
      id: previa?.id ?? null,
      fondoId: op.fondoId,
      fondoNombre: op.fondoNombre,
      operacionId: op.id,
      operacionNombre: op.nombre,
      tipo: ev.tipo,
      claveUnica: ev.claveUnica,
      mensaje: previa?.estado === "ATENDIDA" ? previa.mensaje : ev.mensaje,
      severidad:
        previa?.estado === "ATENDIDA" ? normalizarSeveridad(previa.severidad) : ev.severidad,
      estado: previa?.estado ?? "ACTIVA",
      detectadaEn: (previa?.detectadaEn ?? hoy).toISOString(),
      resueltaEn: previa?.resueltaEn ? previa.resueltaEn.toISOString() : null,
      persistida: Boolean(previa),
    });
  }

  for (const previa of op.alertasSupervision) {
    if (!vistas.has(previa.claveUnica)) {
      alertasDto.push({
        id: previa.id,
        fondoId: previa.fondoId,
        fondoNombre: op.fondoNombre,
        operacionId: previa.operacionId,
        operacionNombre: op.nombre,
        tipo: previa.tipo,
        claveUnica: previa.claveUnica,
        mensaje: previa.mensaje,
        severidad: normalizarSeveridad(previa.severidad),
        estado: previa.estado,
        detectadaEn: previa.detectadaEn.toISOString(),
        resueltaEn: previa.resueltaEn ? previa.resueltaEn.toISOString() : null,
        persistida: true,
      });
    }
  }

  alertasDto.sort((a, b) => {
    if (a.estado !== b.estado) {
      return a.estado === "ACTIVA" ? -1 : 1;
    }
    if (a.severidad !== b.severidad) {
      return a.severidad === "DANGER" ? -1 : 1;
    }
    return b.detectadaEn.localeCompare(a.detectadaEn);
  });

  const alertasActivas = alertasDto.filter((a) => a.estado === "ACTIVA");

  const resumen: ProyectoResumenSupervisionDTO = {
    id: op.id,
    fondoId: op.fondoId,
    nombre: op.nombre,
    tipo: op.tipo,
    estado: op.estado,
    etapa: op.etapa,
    moneda: op.moneda,
    originadorNombre: op.originadorNombre,
    responsableNombre: op.responsableNombre,
    montoDesembolsado: redondearMonto(montoDesembolsado).toFixed(2),
    saldoCapital: saldo.toFixed(2),
    tasacionVigente: tasacion.total.toFixed(2),
    ltvPct: ltv.ltvPct !== null ? ltv.ltvPct.toFixed(2) : null,
    ltvEstado: ltv.estado,
    cuotasTotal: cuotasDto.length,
    cuotasPagadas,
    cuotasAtrasadas,
    maxDiasAtraso,
    avanceObraPct: ultimoAvance,
    unidadesVendidasPct: ultimasVentas,
    cobranzaVentasPct: ultimaCobranza,
    alertasActivas: alertasActivas.length,
    alertaPrincipal: alertasActivas[0]?.mensaje ?? null,
  };

  return {
    resumen,
    saldo,
    tasacion,
    ltv,
    evaluadas,
    cuotasDto,
    garantiasDto,
    reportesDto,
    comentariosDto,
    alertasDto,
  };
}

export function crearServicioSupervision(deps: DependenciasSupervision) {
  const { repositorio, almacenamiento } = deps;
  const obtenerHoy = () => fechaHoyLimaUtc(deps.ahora ? deps.ahora() : new Date());
  const obtenerAhora = () => (deps.ahora ? deps.ahora() : new Date());

  async function sincronizarAlertasOperacion(
    actor: UsuarioAcceso,
    operacionId: string,
    ipAddress?: string | null,
  ) {
    const op = await repositorio.obtenerOperacionPorId(operacionId);
    if (!op) {
      return null;
    }
    const fondo = await repositorio.obtenerFondoPorId(op.fondoId);
    if (!fondo) {
      return null;
    }
    const hoy = obtenerHoy();
    const ahora = obtenerAhora();
    const cfg = resolverConfiguracionLtv(fondo);
    const calculado = calcularMetricasOperacion(op, cfg, hoy);
    const plan = planificarSincronizacionAlertas(calculado.evaluadas, op.alertasSupervision);

    const hayCambios =
      plan.crear.length > 0 || plan.actualizar.length > 0 || plan.resolverIds.length > 0;
    if (!hayCambios) {
      return { creadas: 0, actualizadas: 0, resueltas: 0 };
    }

    await repositorio.aplicarSincronizacionAlertas(op.fondoId, op.id, plan, ahora, {
      actorId: actor.id,
      actorEmail: actor.email ?? null,
      action: "SUPERVISION_ALERTAS_SINCRONIZADAS",
      entityType: "operacion",
      entityId: op.id,
      metadata: {
        fondoId: op.fondoId,
        operacionId: op.id,
        creadas: plan.crear.length,
        actualizadas: plan.actualizar.length,
        resueltas: plan.resolverIds.length,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      creadas: plan.crear.length,
      actualizadas: plan.actualizar.length,
      resueltas: plan.resolverIds.length,
    };
  }

  async function construirVistaProyecto(
    actor: UsuarioAcceso,
    operacionId: string,
  ): Promise<VistaProyectoSupervisionDTO> {
    const op = await repositorio.obtenerOperacionPorId(operacionId);
    if (!op) {
      throw new ErrorSupervision("No se encontró el proyecto solicitado.", "NO_ENCONTRADO", 404);
    }
    exigirVerFondo(actor, op.fondoId);

    const fondo = await repositorio.obtenerFondoPorId(op.fondoId);
    if (!fondo) {
      throw new ErrorSupervision("No se encontró el fondo del proyecto.", "NO_ENCONTRADO", 404);
    }

    const hoy = obtenerHoy();
    const cfg = resolverConfiguracionLtv(fondo);
    const calculado = calcularMetricasOperacion(op, cfg, hoy);
    const bitacora = await repositorio.obtenerBitacoraProyecto(op.id);

    const bitacoraDto: BitacoraSupervisionItemDTO[] = bitacora.map((item) => ({
      id: item.id,
      action: item.action,
      actorEmail: item.actorEmail,
      entityType: item.entityType,
      entityId: item.entityId,
      metadata: item.metadata,
      createdAt: item.createdAt.toISOString(),
    }));

    return {
      proyecto: calculado.resumen,
      fondoNombre: fondo.nombre,
      fondoCodigo: fondo.codigo,
      desembolsoFecha: op.desembolsoFecha ? op.desembolsoFecha.toISOString() : null,
      configuracionLtv: cfg,
      tasacionFechaReciente: calculado.tasacion.fechaMasReciente
        ? calculado.tasacion.fechaMasReciente.toISOString()
        : null,
      tasacionUsoMarcador: calculado.tasacion.usoMarcadorComputaEnLtv,
      cuotas: calculado.cuotasDto,
      garantias: calculado.garantiasDto,
      reportes: calculado.reportesDto,
      comentarios: calculado.comentariosDto,
      alertas: calculado.alertasDto,
      bitacora: bitacoraDto,
      puedeOperar: puedeOperarSupervisionFondo(actor, fondo.id),
      puedeEditarUmbrales: puedeEditarUmbralesLtvFondo(actor, fondo.id),
    };
  }

  return {
    async obtenerPanelSupervision(
      usuario: UsuarioAcceso | null | undefined,
      opciones: {
        vista?: string | null;
        fondoId?: string | null;
        operacionId?: string | null;
      } = {},
    ): Promise<PanelSupervisionDTO> {
      const actor = exigirAccesoModulo(usuario);
      const permitidos = obtenerFondosSupervisionPermitidos(actor);
      const fondos = await repositorio.listarFondos(permitidos);
      const hoy = obtenerHoy();

      const vistaSolicitada: "resumen" | "proyecto" | "alertas" =
        opciones.vista === "alertas" ? "alertas" : opciones.operacionId ? "proyecto" : "resumen";

      if (opciones.fondoId) {
        exigirVerFondo(actor, opciones.fondoId);
      }

      let operacionPedida: OperacionSupervisionRegistro | null = null;
      if (opciones.operacionId) {
        operacionPedida = await repositorio.obtenerOperacionPorId(opciones.operacionId);
        if (!operacionPedida) {
          throw new ErrorSupervision(
            "No se encontró el proyecto solicitado.",
            "NO_ENCONTRADO",
            404,
          );
        }
        exigirVerFondo(actor, operacionPedida.fondoId);
      }

      const fondoIds = fondos.map((f) => f.id);
      const todasOperaciones =
        fondoIds.length > 0 ? await repositorio.listarOperacionesSupervisadas(fondoIds) : [];
      const supervisadas = todasOperaciones.filter(esProyectoSupervisado);

      const mapaCfg = new Map(fondos.map((f) => [f.id, resolverConfiguracionLtv(f)]));
      const mapaMetricasOp = new Map<string, ReturnType<typeof calcularMetricasOperacion>>();

      const alertasGlobales: AlertaSupervisionDTO[] = [];
      for (const op of supervisadas) {
        const cfg = mapaCfg.get(op.fondoId);
        if (!cfg) continue;
        const metricas = calcularMetricasOperacion(op, cfg, hoy);
        mapaMetricasOp.set(op.id, metricas);
        alertasGlobales.push(...metricas.alertasDto);
      }

      alertasGlobales.sort((a, b) => {
        if (a.estado !== b.estado) return a.estado === "ACTIVA" ? -1 : 1;
        if (a.severidad !== b.severidad) return a.severidad === "DANGER" ? -1 : 1;
        return (
          a.fondoNombre.localeCompare(b.fondoNombre) ||
          a.operacionNombre.localeCompare(b.operacionNombre)
        );
      });

      const fondosDto: FondoResumenSupervisionDTO[] = fondos.map((f) => {
        const opsFondo = supervisadas.filter((o) => o.fondoId === f.id);
        const alertasActivasFondo = alertasGlobales.filter(
          (a) => a.fondoId === f.id && a.estado === "ACTIVA",
        ).length;
        return {
          id: f.id,
          codigo: f.codigo,
          nombre: f.nombre,
          moneda: f.moneda,
          tipoRenta: f.tipoRenta,
          estado: f.estado,
          tasaObjetivo: new Prisma.Decimal(f.tasaObjetivo).toFixed(2),
          proyectosSupervisados: opsFondo.length,
          alertasActivas: alertasActivasFondo,
          configuracionLtv: mapaCfg.get(f.id)!,
        };
      });

      const fondoActivoId =
        operacionPedida?.fondoId ?? opciones.fondoId ?? fondosDto[0]?.id ?? null;
      const fondoActivo = fondoActivoId
        ? (fondosDto.find((f) => f.id === fondoActivoId) ?? null)
        : null;

      const opsFondoActivo = fondoActivoId
        ? supervisadas.filter((o) => o.fondoId === fondoActivoId)
        : [];
      const proyectosFondo: ProyectoResumenSupervisionDTO[] = opsFondoActivo
        .map((op) => mapaMetricasOp.get(op.id)?.resumen)
        .filter((item): item is ProyectoResumenSupervisionDTO => Boolean(item));

      let resumenFondo: ResumenFinancieroFondoDTO | null = null;
      if (fondoActivo) {
        const datosCaja = await repositorio.obtenerDatosCajaFondo(fondoActivo.id);
        const saldosActivos = opsFondoActivo
          .filter((op) => op.estado !== "PAGADA" && op.moneda === fondoActivo.moneda)
          .map((op) => mapaMetricasOp.get(op.id)?.saldo ?? new Prisma.Decimal(0));

        const calculado = calcularResumenFondo({
          moneda: fondoActivo.moneda,
          tasaObjetivo: fondoActivo.tasaObjetivo,
          compromisosTotal: datosCaja.compromisosTotal,
          proyectosActivosSaldos: saldosActivos,
          movimientosBancarios: datosCaja.movimientosBancarios,
          aportes: datosCaja.aportes,
          desembolsos: datosCaja.desembolsos,
          abonosPagados: datosCaja.abonosPagados,
          abonosProgramados: datosCaja.abonosProgramados,
          flujosMensuales: datosCaja.flujosMensuales,
        });

        resumenFondo = {
          moneda: calculado.moneda,
          colocado: calculado.colocado.toFixed(2),
          compromisosTotal: calculado.compromisosTotal.toFixed(2),
          porcentajeSobreCompromisos:
            calculado.porcentajeSobreCompromisos !== null
              ? calculado.porcentajeSobreCompromisos.toFixed(2)
              : null,
          caja: calculado.caja.toFixed(2),
          cajaFuente: calculado.cajaFuente,
          rentabilidadObjetivoPct: calculado.rentabilidadObjetivoPct.toFixed(2),
          proximoPagoParticipes: calculado.proximoPagoParticipes
            ? {
                fecha: calculado.proximoPagoParticipes.fecha.toISOString(),
                montoTotal: calculado.proximoPagoParticipes.montoTotal.toFixed(2),
                moneda: calculado.proximoPagoParticipes.moneda,
                cantidadAbonos: calculado.proximoPagoParticipes.cantidadAbonos,
              }
            : null,
          cantidadParticipes: datosCaja.cantidadParticipes,
        };
      }

      const proyectoActivo = operacionPedida
        ? await construirVistaProyecto(actor, operacionPedida.id)
        : null;

      return {
        vista: proyectoActivo ? "proyecto" : vistaSolicitada,
        usuario: {
          id: actor.id,
          nombre: actor.nombre ?? actor.email ?? "Usuario",
          email: actor.email ?? "",
          rol: actor.rol,
        },
        fondos: fondosDto,
        fondoActivoId,
        fondoActivo,
        resumenFondo,
        proyectosFondo,
        proyectoActivo,
        alertasGlobales,
        totalAlertasActivas: alertasGlobales.filter((a) => a.estado === "ACTIVA").length,
        puedeOperarFondoActivo: fondoActivoId
          ? puedeOperarSupervisionFondo(actor, fondoActivoId)
          : false,
        puedeEditarUmbralesFondoActivo: fondoActivoId
          ? puedeEditarUmbralesLtvFondo(actor, fondoActivoId)
          : false,
      };
    },

    async obtenerVistaProyectoSupervision(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
    ): Promise<VistaProyectoSupervisionDTO> {
      const actor = exigirAccesoModulo(usuario);
      return construirVistaProyecto(actor, operacionId);
    },

    async actualizarUmbralesLtv(
      usuario: UsuarioAcceso | null | undefined,
      fondoId: string,
      input: EntradaActualizarUmbralesLtv,
    ): Promise<ConfiguracionLtvDTO> {
      const actor = exigirAdministrarFondo(usuario, fondoId);
      const fondo = await repositorio.obtenerFondoPorId(fondoId);
      if (!fondo) {
        throw new ErrorSupervision("No se encontró el fondo seleccionado.", "NO_ENCONTRADO", 404);
      }

      const anterior = resolverConfiguracionLtv(fondo);
      const validado = validarUmbralesLtv(input);
      const guardado = await repositorio.guardarConfiguracionLtv(
        {
          fondoId,
          ltvAlertaPct: validado.ltvAlertaPct.toFixed(2),
          ltvTopePct: validado.ltvTopePct.toFixed(2),
          actualizadoPorId: actor.id,
          actualizadoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_UMBRALES_LTV_ACTUALIZADOS",
          entityType: "fondo",
          entityId: fondoId,
          metadata: {
            fondoId,
            ltvAlertaAnterior: anterior.ltvAlertaPct,
            ltvTopeAnterior: anterior.ltvTopePct,
            ltvAlertaNuevo: validado.ltvAlertaPct.toFixed(2),
            ltvTopeNuevo: validado.ltvTopePct.toFixed(2),
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      // Re-evaluar alertas de los proyectos supervisados del fondo con los nuevos umbrales.
      const operaciones = await repositorio.listarOperacionesSupervisadas([fondoId]);
      for (const op of operaciones.filter(esProyectoSupervisado)) {
        await sincronizarAlertasOperacion(actor, op.id, input.ipAddress);
      }

      return {
        fondoId: guardado.fondoId,
        ltvAlertaPct: new Prisma.Decimal(guardado.ltvAlertaPct).toFixed(2),
        ltvTopePct: new Prisma.Decimal(guardado.ltvTopePct).toFixed(2),
        actualizadoPorCorreo: guardado.actualizadoPorCorreo,
        updatedAt: guardado.updatedAt.toISOString(),
      };
    },

    async crearCuotaProyecto(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaCrearCuota,
    ): Promise<VistaProyectoSupervisionDTO> {
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorSupervision("No se encontró el proyecto solicitado.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(usuario, op.fondoId);

      const validado = validarNuevaCuota({
        numero: input.numero,
        fechaVencimiento: input.fechaVencimiento,
        capital: input.capital,
        interes: input.interes,
        moneda: input.moneda ?? op.moneda,
      });

      if (op.cuotasProyecto.some((c) => c.numero === validado.numero)) {
        throw new ErrorSupervision(
          `Ya existe la cuota ${validado.numero} en este proyecto.`,
          "CUOTA_DUPLICADA",
          409,
        );
      }

      const hoy = obtenerHoy();
      const estadoInicial = estadoEfectivoCuota(validado.fechaVencimiento, "PENDIENTE", hoy);

      await repositorio.crearCuota(
        {
          operacionId: op.id,
          numero: validado.numero,
          fechaVencimiento: validado.fechaVencimiento,
          capital: validado.capital.toFixed(2),
          interes: validado.interes.toFixed(2),
          moneda: validado.moneda,
          estado: estadoInicial,
          registradoPorId: actor.id,
          registradoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_CUOTA_CREADA",
          entityType: "cuota_proyecto",
          entityId: null,
          metadata: {
            fondoId: op.fondoId,
            operacionId: op.id,
            numero: validado.numero,
            fechaVencimiento: validado.fechaVencimiento.toISOString(),
            capital: validado.capital.toFixed(2),
            interes: validado.interes.toFixed(2),
            moneda: validado.moneda,
            estado: estadoInicial,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      await sincronizarAlertasOperacion(actor, op.id, input.ipAddress);
      return construirVistaProyecto(actor, op.id);
    },

    async registrarPagoCuota(
      usuario: UsuarioAcceso | null | undefined,
      cuotaId: string,
      input: EntradaRegistrarPagoCuota,
    ): Promise<VistaProyectoSupervisionDTO> {
      const cuota = await repositorio.obtenerCuotaPorId(cuotaId);
      if (!cuota) {
        throw new ErrorSupervision("No se encontró la cuota seleccionada.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(usuario, cuota.fondoId);

      if (cuota.estado === "PAGADA") {
        throw new ErrorSupervision(
          "Esta cuota ya tiene un pago registrado.",
          "CUOTA_YA_PAGADA",
          409,
        );
      }

      const validado = validarPagoCuota(input);

      await repositorio.registrarPagoCuota(
        cuota.id,
        {
          pagadoEn: validado.pagadoEn,
          montoPagado: validado.montoPagado.toFixed(2),
          referenciaPago: validado.referenciaPago,
          registradoPorId: actor.id,
          registradoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_PAGO_CUOTA_REGISTRADO",
          entityType: "cuota_proyecto",
          entityId: cuota.id,
          metadata: {
            fondoId: cuota.fondoId,
            operacionId: cuota.operacionId,
            cuotaNumero: cuota.numero,
            pagadoEn: validado.pagadoEn.toISOString(),
            montoPagado: validado.montoPagado.toFixed(2),
            moneda: cuota.moneda,
            referenciaPago: validado.referenciaPago,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      await sincronizarAlertasOperacion(actor, cuota.operacionId, input.ipAddress);
      return construirVistaProyecto(actor, cuota.operacionId);
    },

    async crearGarantia(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaGarantia,
    ): Promise<VistaProyectoSupervisionDTO> {
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorSupervision("No se encontró el proyecto solicitado.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(usuario, op.fondoId);
      const validado = validarGarantia(input);

      await repositorio.crearGarantia(
        {
          operacionId: op.id,
          tipo: validado.tipo,
          titulo: validado.titulo,
          detalle: validado.detalle,
          moneda: validado.moneda ?? op.moneda,
          valorDeclarado: validado.valorDeclarado ? validado.valorDeclarado.toFixed(2) : null,
          tasacionVigente: validado.tasacionVigente ? validado.tasacionVigente.toFixed(2) : null,
          fechaTasacion: validado.fechaTasacion,
          venceTasacionEn: validado.venceTasacionEn,
          vencePolizaORenuevaEn: validado.vencePolizaORenuevaEn,
          estado: validado.estado,
          computaEnLtv: validado.computaEnLtv,
          actualizadoPorId: actor.id,
          actualizadoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_GARANTIA_CREADA",
          entityType: "garantia",
          entityId: null,
          metadata: {
            fondoId: op.fondoId,
            operacionId: op.id,
            tipo: validado.tipo,
            titulo: validado.titulo,
            tasacionVigente: validado.tasacionVigente?.toFixed(2) ?? null,
            computaEnLtv: validado.computaEnLtv,
            estado: validado.estado,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      await sincronizarAlertasOperacion(actor, op.id, input.ipAddress);
      return construirVistaProyecto(actor, op.id);
    },

    async actualizarGarantia(
      usuario: UsuarioAcceso | null | undefined,
      garantiaId: string,
      input: EntradaGarantia,
    ): Promise<VistaProyectoSupervisionDTO> {
      const garantia = await repositorio.obtenerGarantiaPorId(garantiaId);
      if (!garantia) {
        throw new ErrorSupervision(
          "No se encontró la garantía seleccionada.",
          "NO_ENCONTRADO",
          404,
        );
      }
      const actor = exigirOperarFondo(usuario, garantia.fondoId);
      const validado = validarGarantia(input);

      await repositorio.actualizarGarantia(
        garantia.id,
        {
          tipo: validado.tipo,
          titulo: validado.titulo,
          detalle: validado.detalle,
          moneda: validado.moneda ?? garantia.moneda,
          valorDeclarado: validado.valorDeclarado ? validado.valorDeclarado.toFixed(2) : null,
          tasacionVigente: validado.tasacionVigente ? validado.tasacionVigente.toFixed(2) : null,
          fechaTasacion: validado.fechaTasacion,
          venceTasacionEn: validado.venceTasacionEn,
          vencePolizaORenuevaEn: validado.vencePolizaORenuevaEn,
          estado: validado.estado,
          computaEnLtv: validado.computaEnLtv,
          actualizadoPorId: actor.id,
          actualizadoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_GARANTIA_ACTUALIZADA",
          entityType: "garantia",
          entityId: garantia.id,
          metadata: {
            fondoId: garantia.fondoId,
            operacionId: garantia.operacionId,
            titulo: validado.titulo,
            tasacionAnterior: garantia.tasacionVigente,
            tasacionNueva: validado.tasacionVigente?.toFixed(2) ?? null,
            venceTasacionEn: validado.venceTasacionEn?.toISOString() ?? null,
            vencePolizaORenuevaEn: validado.vencePolizaORenuevaEn?.toISOString() ?? null,
            estadoAnterior: garantia.estado,
            estadoNuevo: validado.estado,
            computaEnLtv: validado.computaEnLtv,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      await sincronizarAlertasOperacion(actor, garantia.operacionId, input.ipAddress);
      return construirVistaProyecto(actor, garantia.operacionId);
    },

    async subirReporteOriginador(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaSubirReporteOriginador,
    ): Promise<VistaProyectoSupervisionDTO> {
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorSupervision("No se encontró el proyecto solicitado.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(usuario, op.fondoId);

      const tieneArchivo = Boolean(input.archivo);
      const validado = validarNuevoReporteOriginador({
        periodo: input.periodo,
        nombre: input.nombre,
        subidoPorNombre: input.subidoPorNombre,
        estadoRevision: input.estadoRevision,
        tieneArchivo,
      });

      let documentoPayload: {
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
      } | null = null;

      if (input.archivo) {
        // Reutiliza exactamente la misma validación de tipo/tamaño de Documentos.
        const archivo = validarArchivoDocumento(input.archivo);
        const hashSha256 = calcularSha256(archivo.buffer);
        const codigoDocumento = normalizarCodigoDocumento(
          undefined,
          `rep-${validado.periodo}-${validado.nombre}`,
        );
        const ruta = construirClaveAlmacenamientoReporte(
          op.fondoId,
          codigoDocumento,
          archivo.extension,
        );
        await almacenamiento.guardar(ruta, archivo.buffer, archivo.mimeType);

        documentoPayload = {
          fondoId: op.fondoId,
          codigoDocumento,
          nombre: `${validado.nombre} (${validado.periodo})`,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          tamanoBytes: archivo.tamanoBytes,
          ruta,
          hashSha256,
          subidoPorId: actor.id,
          subidoPorCorreo: actor.email ?? "",
        };
      }

      await repositorio.crearReporteOriginador(
        {
          operacionId: op.id,
          periodo: validado.periodo,
          nombre: validado.nombre,
          subidoPorNombre: validado.subidoPorNombre ?? actor.nombre ?? actor.email ?? null,
          subidoPorId: actor.id,
          estadoRevision: validado.estadoRevision,
          documento: documentoPayload,
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_REPORTE_SUBIDO",
          entityType: "reporte_originador",
          entityId: null,
          metadata: {
            fondoId: op.fondoId,
            operacionId: op.id,
            periodo: validado.periodo,
            nombre: validado.nombre,
            estadoRevision: validado.estadoRevision,
            tieneArchivo,
            visibleParaInversionistas: false,
            nombreArchivo: documentoPayload?.nombreArchivo ?? null,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      await sincronizarAlertasOperacion(actor, op.id, input.ipAddress);
      return construirVistaProyecto(actor, op.id);
    },

    async revisarReporteOriginador(
      usuario: UsuarioAcceso | null | undefined,
      reporteId: string,
      input: EntradaRevisarReporte,
    ): Promise<VistaProyectoSupervisionDTO> {
      const reporte = await repositorio.obtenerReportePorId(reporteId);
      if (!reporte) {
        throw new ErrorSupervision("No se encontró el reporte seleccionado.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(usuario, reporte.fondoId);
      const validado = validarRevisionReporte(input);

      await repositorio.revisarReporteOriginador(
        reporte.id,
        {
          estadoRevision: validado.estadoRevision,
          observacionRevision: validado.observacionRevision,
          revisadoPorId: actor.id,
          revisadoPorCorreo: actor.email ?? "",
          revisadoEn: obtenerAhora(),
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_REPORTE_REVISADO",
          entityType: "reporte_originador",
          entityId: reporte.id,
          metadata: {
            fondoId: reporte.fondoId,
            operacionId: reporte.operacionId,
            periodo: reporte.periodo,
            nombre: reporte.nombre,
            estadoAnterior: reporte.estadoRevision,
            estadoNuevo: validado.estadoRevision,
            observacionRevision: validado.observacionRevision,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      await sincronizarAlertasOperacion(actor, reporte.operacionId, input.ipAddress);
      return construirVistaProyecto(actor, reporte.operacionId);
    },

    async descargarDocumentoReporte(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaReporte> {
      const actor = exigirAccesoModulo(usuario);
      const doc = await repositorio.obtenerDocumentoPorId(documentoId);
      if (!doc) {
        throw new ErrorSupervision("No se encontró el documento solicitado.", "NO_ENCONTRADO", 404);
      }
      exigirVerFondo(actor, doc.fondoId);

      const bytes = await almacenamiento.leer(doc.ruta);
      const hashCalculado = calcularSha256(bytes);

      if (hashCalculado !== doc.hashSha256) {
        await repositorio.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "DOCUMENTO_INTEGRIDAD_INVALIDA",
          entityType: "documento",
          entityId: doc.id,
          metadata: {
            fondoId: doc.fondoId,
            codigoDocumento: doc.codigoDocumento,
            hashEsperado: doc.hashSha256,
            hashCalculado,
          },
          ipAddress: ipAddress ?? null,
        });
        throw new ErrorSupervision(
          "La integridad del archivo no coincide con el registro original.",
          "INTEGRIDAD_INVALIDA",
          500,
        );
      }

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "SUPERVISION_REPORTE_DESCARGADO",
        entityType: "documento",
        entityId: doc.id,
        metadata: {
          fondoId: doc.fondoId,
          codigoDocumento: doc.codigoDocumento,
          nombreArchivo: doc.nombreArchivo,
          hashSha256: hashCalculado,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        hashSha256: hashCalculado,
      };
    },

    async crearComentarioSupervision(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaCrearComentario,
    ): Promise<VistaProyectoSupervisionDTO> {
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorSupervision("No se encontró el proyecto solicitado.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(usuario, op.fondoId);
      const validado = validarComentarioSupervision(input);

      const auditorias: RegistroAuditoriaSupervision[] = [
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_COMENTARIO_CREADO",
          entityType: "comentario_supervision",
          entityId: null,
          metadata: {
            fondoId: op.fondoId,
            operacionId: op.id,
            mes: validado.mes,
            esHechoRelevantePublicable: validado.esHechoRelevantePublicable,
          },
          ipAddress: input.ipAddress ?? null,
        },
      ];

      if (validado.esHechoRelevantePublicable) {
        auditorias.push({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_HECHO_RELEVANTE_MARCADO",
          entityType: "comentario_supervision",
          entityId: null,
          metadata: {
            fondoId: op.fondoId,
            operacionId: op.id,
            mes: validado.mes,
            esHechoRelevantePublicable: true,
            tituloHechoRelevante: validado.tituloHechoRelevante ?? validado.texto.slice(0, 80),
          },
          ipAddress: input.ipAddress ?? null,
        });
      }

      await repositorio.crearComentarioSupervision(
        {
          operacionId: op.id,
          mes: validado.mes,
          texto: validado.texto,
          avanceObraPct: validado.avanceObraPct ? validado.avanceObraPct.toFixed(2) : null,
          unidadesVendidasPct: validado.unidadesVendidasPct
            ? validado.unidadesVendidasPct.toFixed(2)
            : null,
          cobranzaVentasPct: validado.cobranzaVentasPct
            ? validado.cobranzaVentasPct.toFixed(2)
            : null,
          esHechoRelevantePublicable: validado.esHechoRelevantePublicable,
          tituloHechoRelevante: validado.tituloHechoRelevante,
          autorId: actor.id,
          autorNombre: actor.nombre ?? actor.email ?? "Equipo Lockbridge",
          autorCorreo: actor.email ?? "",
        },
        auditorias,
      );

      return construirVistaProyecto(actor, op.id);
    },

    async marcarAlertaAtendida(
      usuario: UsuarioAcceso | null | undefined,
      input: EntradaMarcarAlertaAtendida,
    ): Promise<AlertaSupervisionDTO> {
      const actorBase = exigirAccesoModulo(usuario);
      const ahora = obtenerAhora();
      const hoy = obtenerHoy();

      if (input.alertaId) {
        const previa = await repositorio.obtenerAlertaPorId(input.alertaId);
        if (!previa) {
          throw new ErrorSupervision(
            "No se encontró la alerta seleccionada.",
            "NO_ENCONTRADO",
            404,
          );
        }
        const actor = exigirOperarFondo(actorBase, previa.fondoId);
        const op = await repositorio.obtenerOperacionPorId(previa.operacionId);

        const actualizada = await repositorio.marcarAlertaAtendida(
          {
            alertaId: previa.id,
            fondoId: previa.fondoId,
            operacionId: previa.operacionId,
            claveUnica: previa.claveUnica,
            tipo: previa.tipo,
            mensaje: previa.mensaje,
            severidad: normalizarSeveridad(previa.severidad),
            resueltaEn: ahora,
          },
          {
            actorId: actor.id,
            actorEmail: actor.email ?? null,
            action: "SUPERVISION_ALERTA_ATENDIDA",
            entityType: "alerta_supervision",
            entityId: previa.id,
            metadata: {
              fondoId: previa.fondoId,
              operacionId: previa.operacionId,
              claveUnica: previa.claveUnica,
              tipo: previa.tipo,
            },
            ipAddress: input.ipAddress ?? null,
          },
        );

        return {
          id: actualizada.id,
          fondoId: actualizada.fondoId,
          fondoNombre: op?.fondoNombre ?? "",
          operacionId: actualizada.operacionId,
          operacionNombre: op?.nombre ?? "",
          tipo: actualizada.tipo,
          claveUnica: actualizada.claveUnica,
          mensaje: actualizada.mensaje,
          severidad: normalizarSeveridad(actualizada.severidad),
          estado: actualizada.estado,
          detectadaEn: actualizada.detectadaEn.toISOString(),
          resueltaEn: actualizada.resueltaEn ? actualizada.resueltaEn.toISOString() : null,
          persistida: true,
        };
      }

      if (!input.operacionId || !input.claveUnica) {
        throw new ErrorSupervision(
          "Indica la alerta que deseas marcar como atendida.",
          "VALIDACION",
          400,
        );
      }

      const op = await repositorio.obtenerOperacionPorId(input.operacionId);
      if (!op) {
        throw new ErrorSupervision("No se encontró el proyecto solicitado.", "NO_ENCONTRADO", 404);
      }
      const actor = exigirOperarFondo(actorBase, op.fondoId);
      const fondo = await repositorio.obtenerFondoPorId(op.fondoId);
      if (!fondo) {
        throw new ErrorSupervision("No se encontró el fondo del proyecto.", "NO_ENCONTRADO", 404);
      }

      const cfg = resolverConfiguracionLtv(fondo);
      const metricas = calcularMetricasOperacion(op, cfg, hoy);
      const evaluada = metricas.evaluadas.find((a) => a.claveUnica === input.claveUnica);
      const previa = op.alertasSupervision.find((a) => a.claveUnica === input.claveUnica);

      if (!evaluada && !previa) {
        throw new ErrorSupervision(
          "La alerta indicada ya no se encuentra vigente.",
          "NO_ENCONTRADO",
          404,
        );
      }

      const actualizada = await repositorio.marcarAlertaAtendida(
        {
          alertaId: previa?.id ?? null,
          fondoId: op.fondoId,
          operacionId: op.id,
          claveUnica: input.claveUnica,
          tipo: previa?.tipo ?? evaluada!.tipo,
          mensaje: previa?.mensaje ?? evaluada!.mensaje,
          severidad: previa ? normalizarSeveridad(previa.severidad) : evaluada!.severidad,
          resueltaEn: ahora,
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUPERVISION_ALERTA_ATENDIDA",
          entityType: "alerta_supervision",
          entityId: previa?.id ?? null,
          metadata: {
            fondoId: op.fondoId,
            operacionId: op.id,
            claveUnica: input.claveUnica,
            tipo: previa?.tipo ?? evaluada!.tipo,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      return {
        id: actualizada.id,
        fondoId: actualizada.fondoId,
        fondoNombre: op.fondoNombre,
        operacionId: actualizada.operacionId,
        operacionNombre: op.nombre,
        tipo: actualizada.tipo,
        claveUnica: actualizada.claveUnica,
        mensaje: actualizada.mensaje,
        severidad: normalizarSeveridad(actualizada.severidad),
        estado: actualizada.estado,
        detectadaEn: actualizada.detectadaEn.toISOString(),
        resueltaEn: actualizada.resueltaEn ? actualizada.resueltaEn.toISOString() : null,
        persistida: true,
      };
    },

    async sincronizarAlertasFondo(
      usuario: UsuarioAcceso | null | undefined,
      fondoId: string,
      ipAddress?: string | null,
    ): Promise<{ creadas: number; actualizadas: number; resueltas: number }> {
      const actor = exigirOperarFondo(usuario, fondoId);
      const operaciones = await repositorio.listarOperacionesSupervisadas([fondoId]);
      let creadas = 0;
      let actualizadas = 0;
      let resueltas = 0;

      for (const op of operaciones.filter(esProyectoSupervisado)) {
        const res = await sincronizarAlertasOperacion(actor, op.id, ipAddress);
        if (res) {
          creadas += res.creadas;
          actualizadas += res.actualizadas;
          resueltas += res.resueltas;
        }
      }

      return { creadas, actualizadas, resueltas };
    },
  };
}

export type ServicioSupervision = ReturnType<typeof crearServicioSupervision>;

export type { MonedaSupervision };
