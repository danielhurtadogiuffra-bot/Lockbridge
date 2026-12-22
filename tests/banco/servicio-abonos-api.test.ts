import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AlmacenamientoDiscoLocal } from "../../src/integrations/almacenamiento";
import {
  ApiBancariaBbva,
  ApiBancariaSimulada,
  FormatoInterbankCsv,
  type PayloadWebhookBanco,
} from "../../src/integrations/banco";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  crearServicioAbonos,
  crearServicioConfirmacionBanco,
  type AbonoElegibleDTO,
  type CorridaPagosDetalleDTO,
  type DatosNotificacionPagoConfirmado,
  type EventoAuditoriaAbonosInput,
  type EventoAuditoriaResumen,
  type FondoAbonosDTO,
  type RepositorioAbonos,
  type RepositorioApiBancaria,
} from "../../src/server/abonos";

const USER_PREPARADOR: UsuarioAcceso = {
  id: "u-bo-1",
  email: "backoffice@ejemplo.pe",
  nombre: "Carlos Paredes",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [
    { fondoId: "fnd-api", rol: "BACKOFFICE" },
    { fondoId: "fnd-csv", rol: "BACKOFFICE" },
  ],
};

const USER_APROBADOR: UsuarioAcceso = {
  id: "u-admin-1",
  email: "admin@ejemplo.pe",
  nombre: "Lucía Mendoza",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [
    { fondoId: "fnd-api", rol: "ADMIN" },
    { fondoId: "fnd-csv", rol: "ADMIN" },
  ],
};

function crearEntornoEnMemoria() {
  const fondos: FondoAbonosDTO[] = [
    { id: "fnd-api", codigo: "FND-API-01", nombre: "Fondo Andino", moneda: "PEN" },
    { id: "fnd-csv", codigo: "FND-CSV-02", nombre: "Fondo Pacífico", moneda: "PEN" },
  ];

  const abonosElegibles: AbonoElegibleDTO[] = [
    {
      abonoId: "abn-api-1",
      suscripcionId: "sus-1",
      fondoId: "fnd-api",
      participeId: "prt-1",
      participeNombre: "Diego Morales",
      participeDocumento: "DNI ····4821",
      tipoAbono: "INTERES",
      fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
      moneda: "PEN",
      aporte: new Prisma.Decimal("150000.00"),
      rendimientoBruto: new Prisma.Decimal("4800.00"),
      bancoAbono: "BCP",
      tipoCuentaAbono: "CORRIENTE",
      monedaCuentaAbono: "PEN",
      numeroCuentaAbono: "193-9999999-0-44",
      cuentaEnmascarada: "BCP ···9044",
    },
    {
      abonoId: "abn-api-2",
      suscripcionId: "sus-2",
      fondoId: "fnd-api",
      participeId: "prt-2",
      participeNombre: "Lucía Paredes",
      participeDocumento: "DNI ····3194",
      tipoAbono: "INTERES",
      fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
      moneda: "PEN",
      aporte: new Prisma.Decimal("50000.00"),
      rendimientoBruto: new Prisma.Decimal("1800.00"),
      bancoAbono: "Interbank",
      tipoCuentaAbono: "CORRIENTE",
      monedaCuentaAbono: "PEN",
      numeroCuentaAbono: "898-3000000932",
      cuentaEnmascarada: "Interbank ···0932",
    },
    {
      abonoId: "abn-csv-1",
      suscripcionId: "sus-3",
      fondoId: "fnd-csv",
      participeId: "prt-2",
      participeNombre: "Lucía Paredes",
      participeDocumento: "DNI ····3194",
      tipoAbono: "INTERES",
      fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
      moneda: "PEN",
      aporte: new Prisma.Decimal("50000.00"),
      rendimientoBruto: new Prisma.Decimal("1000.00"),
      bancoAbono: "Interbank",
      tipoCuentaAbono: "CORRIENTE",
      monedaCuentaAbono: "PEN",
      numeroCuentaAbono: "898-3000000932",
      cuentaEnmascarada: "Interbank ···0932",
    },
  ];

  const corridas = new Map<string, CorridaPagosDetalleDTO>();
  const auditorias: Array<{
    id: string;
    actorId: string | null;
    actorEmail: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: unknown;
    createdAt: Date;
  }> = [];
  const estadoAbonos = new Map<string, "PROGRAMADO" | "PAGADO">([
    ["abn-api-1", "PROGRAMADO"],
    ["abn-api-2", "PROGRAMADO"],
    ["abn-csv-1", "PROGRAMADO"],
  ]);
  const correosParticipe = new Map<string, { correo: string; usuarioId: string | null }>([
    ["prt-1", { correo: "diego@ejemplo.pe", usuarioId: "u-inv-1" }],
    ["prt-2", { correo: "lucia@ejemplo.pe", usuarioId: null }],
  ]);

  let seq = 1;
  let audSeq = 1;

  const pushAudit = (evento: {
    actorId: string | null;
    actorEmail: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: unknown;
  }) => {
    auditorias.push({
      id: `aud-${audSeq++}`,
      ...evento,
      createdAt: new Date("2026-12-22T00:10:00.000Z"),
    });
  };

  const repositorio: RepositorioAbonos = {
    async listarFondos(fondosIds) {
      return fondosIds ? fondos.filter((f) => fondosIds.includes(f.id)) : fondos;
    },
    async obtenerFondo(fondoId) {
      return fondos.find((f) => f.id === fondoId) ?? null;
    },
    async listarCorridas() {
      return Array.from(corridas.values());
    },
    async obtenerCorrida(corridaId) {
      const c = corridas.get(corridaId);
      return c ? { ...c, items: c.items.map((i) => ({ ...i })) } : null;
    },
    async listarGruposVencimiento() {
      return [];
    },
    async listarAbonosElegibles(fondoId, fechaPago) {
      const iso = fechaPago.toISOString().slice(0, 10);
      return abonosElegibles.filter(
        (a) => a.fondoId === fondoId && a.fechaProgramada.toISOString().slice(0, 10) === iso,
      );
    },
    async listarParticipesCuentas() {
      return [];
    },
    async obtenerParticipeCuentas() {
      return null;
    },
    async crearCorrida(datos, auditoria) {
      const id = `cor-${seq++}`;
      const fondo = fondos.find((f) => f.id === datos.fondoId)!;
      const corrida: CorridaPagosDetalleDTO = {
        id,
        fondoId: datos.fondoId,
        fondo,
        fechaPago: datos.fechaPago,
        concepto: datos.concepto,
        moneda: datos.moneda,
        tasaRetencionIr: datos.tasaRetencionIr,
        estado: "POR_APROBAR",
        totalBruto: datos.totalBruto,
        totalRetencionIr: datos.totalRetencionIr,
        totalNeto: datos.totalNeto,
        cantidadItems: datos.cantidadItems,
        cantidadBanco: datos.cantidadBanco,
        cantidadManuales: datos.cantidadManuales,
        bancoFormato: datos.bancoFormato,
        preparadoPorId: datos.preparadoPorId,
        preparadoPorCorreo: datos.preparadoPorCorreo,
        preparadoPorNombre: "Carlos Paredes",
        aprobadoPorId: null,
        aprobadoPorCorreo: null,
        aprobadoPorNombre: null,
        aprobadoEn: null,
        archivoClave: null,
        archivoNombre: null,
        archivoMimeType: null,
        archivoHashSha256: null,
        archivoTamanoBytes: null,
        createdAt: new Date("2026-12-22T00:00:00.000Z"),
        updatedAt: new Date("2026-12-22T00:00:00.000Z"),
        items: datos.items.map((item, idx) => ({
          id: `itm-${id}-${idx + 1}`,
          corridaId: id,
          abonoId: item.abonoId,
          participeId: item.participeId,
          participeNombre: item.participeId === "prt-1" ? "Diego Morales" : "Lucía Paredes",
          participeDocumento: item.participeId === "prt-1" ? "DNI ····4821" : "DNI ····3194",
          tipoAbono: "INTERES",
          moneda: item.moneda,
          aporte: item.aporte,
          rendimientoBruto: item.rendimientoBruto,
          retencionIr: item.retencionIr,
          netoAPagar: item.netoAPagar,
          bancoDestino: item.bancoDestino,
          tipoCuentaDestino: item.tipoCuentaDestino,
          monedaCuentaDestino: item.monedaCuentaDestino,
          cuentaDestinoNumero: item.cuentaDestinoNumero,
          cuentaDestinoEnmascarada: item.cuentaDestinoEnmascarada,
          estado: "PENDIENTE",
          motivoManual: null,
          marcadoManualPorId: null,
          marcadoManualEn: null,
          fechaPagada: null,
          pagadoPorId: null,
          pagadoEn: null,
        })),
      };
      corridas.set(id, corrida);
      pushAudit({ ...auditoria, entityId: id });
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async aprobarCorrida(datos, auditoria) {
      const corrida = corridas.get(datos.corridaId)!;
      corrida.estado = "ENVIADO_BANCO";
      corrida.aprobadoPorId = datos.aprobadoPorId;
      corrida.aprobadoPorCorreo = datos.aprobadoPorCorreo;
      corrida.aprobadoPorNombre = "Lucía Mendoza";
      corrida.aprobadoEn = datos.aprobadoEn;
      corrida.cantidadBanco = datos.cantidadBanco;
      corrida.cantidadManuales = datos.cantidadManuales;
      corrida.bancoFormato = datos.bancoFormato;
      corrida.archivoClave = datos.archivoClave;
      corrida.archivoNombre = datos.archivoNombre;
      corrida.archivoMimeType = datos.archivoMimeType;
      corrida.archivoHashSha256 = datos.archivoHashSha256;
      corrida.archivoTamanoBytes = datos.archivoTamanoBytes;
      for (const item of corrida.items) {
        if (datos.itemIdsBanco.includes(item.id)) {
          item.estado = "ENVIADO_BANCO";
        }
      }
      pushAudit(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async anularCorrida(corridaId, auditoria) {
      const corrida = corridas.get(corridaId)!;
      corrida.estado = "ANULADA";
      pushAudit(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async marcarItemManual(params, auditoria) {
      const corrida = corridas.get(params.corridaId)!;
      const item = corrida.items.find((i) => i.id === params.itemId)!;
      item.estado = "MANUAL";
      item.motivoManual = params.motivoManual;
      corrida.cantidadManuales = corrida.items.filter((i) => i.estado === "MANUAL").length;
      corrida.cantidadBanco = corrida.items.length - corrida.cantidadManuales;
      pushAudit(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async restaurarItemABanco(params, auditoria) {
      const corrida = corridas.get(params.corridaId)!;
      const item = corrida.items.find((i) => i.id === params.itemId)!;
      item.estado = "PENDIENTE";
      pushAudit(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async marcarItemsPagados(params, auditoria) {
      const corrida = corridas.get(params.corridaId)!;
      for (const item of corrida.items) {
        if (params.itemIds.includes(item.id)) {
          item.estado = "PAGADO";
          item.fechaPagada = params.fechaPagada;
          estadoAbonos.set(item.abonoId, "PAGADO");
        }
      }
      corrida.estado = params.nuevoEstadoCorrida;
      pushAudit(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async actualizarCuentaParticipe() {
      throw new Error("No usado en esta prueba");
    },
    async registrarAuditoria(evento: EventoAuditoriaAbonosInput) {
      pushAudit(evento);
    },
  };

  const repoApi: RepositorioApiBancaria = {
    async obtenerEventosEnvioApi(corridaId): Promise<EventoAuditoriaResumen[]> {
      return auditorias
        .filter(
          (a) =>
            a.entityType === "corrida_pagos" &&
            a.entityId === corridaId &&
            (a.action === "CORRIDA_ENVIADA_API_BANCARIA" ||
              a.action === "CORRIDA_ENVIO_API_REINTENTO_OMITIDO"),
        )
        .reverse()
        .map((a) => ({
          id: a.id,
          action: a.action,
          metadata: a.metadata,
          createdAt: a.createdAt,
        }));
    },
    async procesarConfirmacionWebhook({ payload, fechaPagadaPorDefecto }) {
      const previo = auditorias.find(
        (a) =>
          a.entityType === "webhook_banco" &&
          a.entityId === payload.eventoId &&
          (a.action === "PAGO_CONFIRMADO_WEBHOOK_BANCO" ||
            a.action === "PAGO_RECHAZADO_WEBHOOK_BANCO"),
      );
      if (previo) {
        return {
          tipo: "DUPLICADO_EVENTO",
          eventoId: payload.eventoId,
          accionPrevia: previo.action,
        };
      }

      const corrida = corridas.get(payload.corridaId);
      if (!corrida) {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_RECHAZADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { motivo: "corrida_no_encontrada" },
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 404,
          codigo: "CORRIDA_NO_ENCONTRADA",
          error: "No se encontró la corrida de pagos indicada.",
        };
      }

      const item = corrida.items.find((i) =>
        payload.itemId && payload.abonoId
          ? i.id === payload.itemId && i.abonoId === payload.abonoId
          : payload.itemId
            ? i.id === payload.itemId
            : i.abonoId === payload.abonoId,
      );
      if (!item) {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_RECHAZADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { motivo: "item_no_encontrado" },
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 404,
          codigo: "ITEM_NO_ENCONTRADO",
          error: "No se encontró la instrucción.",
        };
      }

      if (payload.moneda && payload.moneda !== item.moneda) {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_RECHAZADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { motivo: "moneda_no_coincide" },
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "MONEDA_NO_COINCIDE",
          error: "La moneda no coincide.",
        };
      }

      if (payload.montoNeto && !payload.montoNeto.eq(item.netoAPagar)) {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_RECHAZADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { motivo: "monto_no_coincide" },
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "MONTO_NO_COINCIDE",
          error: "El monto no coincide.",
        };
      }

      if (payload.estado === "PAGADO" && item.estado === "PAGADO") {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_ITEM_YA_PAGADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { itemId: item.id },
        });
        return {
          tipo: "DUPLICADO_YA_PAGADO",
          eventoId: payload.eventoId,
          corridaId: corrida.id,
          itemId: item.id,
          abonoId: item.abonoId,
        };
      }

      if (corrida.estado !== "ENVIADO_BANCO" && corrida.estado !== "PAGADA_PARCIAL") {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_RECHAZADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { motivo: `estado_corrida_invalido:${corrida.estado}` },
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "ESTADO_CORRIDA_INVALIDO",
          error: "La corrida no está enviada al banco.",
        };
      }

      if (item.estado !== "ENVIADO_BANCO") {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "WEBHOOK_BANCO_RECHAZADO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: { motivo: `estado_item_invalido:${item.estado}` },
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "ESTADO_ITEM_INVALIDO",
          error: "El ítem no está enviado al banco.",
        };
      }

      if (payload.estado === "RECHAZADO") {
        pushAudit({
          actorId: null,
          actorEmail: "banco@webhook",
          action: "PAGO_RECHAZADO_WEBHOOK_BANCO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: {
            corridaId: corrida.id,
            itemId: item.id,
            motivoRechazo: payload.motivoRechazo,
          },
        });
        return {
          tipo: "RECHAZO_REGISTRADO",
          eventoId: payload.eventoId,
          corridaId: corrida.id,
          itemId: item.id,
          abonoId: item.abonoId,
        };
      }

      const fechaPagada = payload.fechaPagada ?? fechaPagadaPorDefecto;
      item.estado = "PAGADO";
      item.fechaPagada = fechaPagada;
      estadoAbonos.set(item.abonoId, "PAGADO");
      const todosPagados = corrida.items.every((i) => i.estado === "PAGADO");
      corrida.estado = todosPagados ? "PAGADA" : "PAGADA_PARCIAL";

      pushAudit({
        actorId: null,
        actorEmail: "banco@webhook",
        action: "PAGO_CONFIRMADO_WEBHOOK_BANCO",
        entityType: "webhook_banco",
        entityId: payload.eventoId,
        metadata: {
          corridaId: corrida.id,
          itemId: item.id,
          abonoId: item.abonoId,
          moneda: item.moneda,
          netoAPagar: item.netoAPagar.toFixed(2),
          estadoCorridaResultante: corrida.estado,
        },
      });

      const info = correosParticipe.get(item.participeId)!;
      return {
        tipo: "CONFIRMADO",
        eventoId: payload.eventoId,
        corridaId: corrida.id,
        itemId: item.id,
        abonoId: item.abonoId,
        estadoCorrida: corrida.estado,
        notificacion: {
          corridaId: corrida.id,
          itemId: item.id,
          abonoId: item.abonoId,
          fondoId: corrida.fondoId,
          fondoNombre: corrida.fondo.nombre,
          participeId: item.participeId,
          participeNombre: item.participeNombre,
          participeCorreo: info.correo,
          participeUsuarioId: info.usuarioId,
          tipoAbono: item.tipoAbono,
          moneda: item.moneda,
          netoAPagar: item.netoAPagar,
          fechaPagada,
          referenciaBanco: payload.referenciaBanco,
        },
      };
    },
    async registrarAuditoria(evento) {
      pushAudit(evento);
    },
  };

  return { repositorio, repoApi, corridas, auditorias, estadoAbonos };
}

describe("servicio de abonos con API bancaria y confirmaciones webhook", () => {
  let tmpDir = "";

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-banco-api-test-"));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("usa CSV para fondos inactivos y API bancaria (con doble control e idempotencia) para fondos activos", async () => {
    const { repositorio, repoApi, auditorias } = crearEntornoEnMemoria();
    const apiSimulada = new ApiBancariaSimulada({
      ahora: () => new Date("2026-12-22T00:10:00.000Z"),
    });
    const enviarSpy = vi.spyOn(apiSimulada, "enviarCorrida");

    const servicio = crearServicioAbonos({
      repositorio,
      almacenamiento: new AlmacenamientoDiscoLocal(tmpDir),
      formatoPagos: new FormatoInterbankCsv(),
      apiBancaria: apiSimulada,
      repositorioApiBancaria: repoApi,
      esFondoApiActivo: (codigo) => codigo === "FND-API-01",
      ahora: () => new Date("2026-12-22T00:10:00.000Z"),
    });

    // 1. Fondo NO activo: conserva el flujo de archivo masivo CSV (paquete 15)
    const corridaCsv = await servicio.prepararCorrida(USER_PREPARADOR, {
      fondoId: "fnd-csv",
      fecha: "2026-12-31",
      concepto: "Pago por archivo masivo",
      tasaRetencionIr: "5.00",
    });
    const aprobadaCsv = await servicio.aprobarCorrida(USER_APROBADOR, corridaCsv.id);
    expect(aprobadaCsv.bancoFormato).toBe("INTERBANK_CSV");
    expect(aprobadaCsv.archivoClave).toBeTruthy();
    expect(enviarSpy).not.toHaveBeenCalled();

    // 2. Fondo activo: exige doble control antes de enviar por API
    const corridaApi = await servicio.prepararCorrida(USER_PREPARADOR, {
      fondoId: "fnd-api",
      fecha: "2026-12-31",
      concepto: "Pago por API bancaria",
      tasaRetencionIr: "5.00",
    });
    await expect(servicio.aprobarCorrida(USER_PREPARADOR, corridaApi.id)).rejects.toMatchObject({
      codigo: "DOBLE_CONTROL_REQUERIDO",
      statusHttp: 403,
    });
    expect(enviarSpy).not.toHaveBeenCalled();

    // 3. Aprobación por otro usuario envía al banco por API y no genera CSV
    const aprobadaApi = await servicio.aprobarCorrida(USER_APROBADOR, corridaApi.id);
    expect(aprobadaApi.estado).toBe("ENVIADO_BANCO");
    expect(aprobadaApi.bancoFormato).toBe("API_SIMULADO");
    expect(aprobadaApi.archivoClave).toBeNull();
    expect(enviarSpy).toHaveBeenCalledTimes(1);

    const auditEnvio = auditorias.find((a) => a.action === "CORRIDA_ENVIADA_API_BANCARIA");
    expect(auditEnvio).toBeTruthy();
    expect(JSON.stringify(auditEnvio?.metadata)).not.toContain("193-9999999-0-44");
    expect(JSON.stringify(auditEnvio?.metadata)).not.toContain("898-3000000932");

    // 4. Reintento explícito: no vuelve a llamar a enviarCorrida porque las claves ya fueron enviadas
    const reintento = await servicio.enviarCorridaPorApi(USER_APROBADOR, corridaApi.id);
    expect(reintento.enviado).toBe(false);
    expect(reintento.omitidoPorIdempotencia).toBe(true);
    expect(reintento.cantidadInstruccionesEnviadas).toBe(0);
    expect(reintento.cantidadOmitidas).toBe(2);
    expect(enviarSpy).toHaveBeenCalledTimes(1);
    expect(auditorias.some((a) => a.action === "CORRIDA_ENVIO_API_REINTENTO_OMITIDO")).toBe(true);

    // 5. Consulta de estado del lote enviado
    const estadoBanco = await servicio.consultarEstadoCorridaBanco(USER_APROBADOR, corridaApi.id);
    expect(estadoBanco.ok).toBe(true);
    if (estadoBanco.ok) {
      expect(estadoBanco.estado).toBe("RECIBIDA");
    }
  });

  it("mantiene la corrida POR_APROBAR y audita el error si la API bancaria falla", async () => {
    const { repositorio, repoApi, auditorias } = crearEntornoEnMemoria();
    const servicio = crearServicioAbonos({
      repositorio,
      almacenamiento: new AlmacenamientoDiscoLocal(tmpDir),
      formatoPagos: new FormatoInterbankCsv(),
      apiBancaria: new ApiBancariaBbva({}, {}),
      repositorioApiBancaria: repoApi,
      esFondoApiActivo: () => true,
    });

    const corrida = await servicio.prepararCorrida(USER_PREPARADOR, {
      fondoId: "fnd-api",
      fecha: "2026-12-31",
      concepto: "Intento con BBVA sin configurar",
      tasaRetencionIr: "5.00",
    });

    await expect(servicio.aprobarCorrida(USER_APROBADOR, corrida.id)).rejects.toMatchObject({
      codigo: "PROVEEDOR_NO_CONFIGURADO",
      statusHttp: 503,
    });

    const recargada = await servicio.obtenerCorrida(USER_APROBADOR, corrida.id);
    expect(recargada.estado).toBe("POR_APROBAR");
    expect(auditorias.some((a) => a.action === "CORRIDA_ENVIO_API_FALLIDO")).toBe(true);
  });

  it("procesa confirmaciones webhook de forma idempotente, valida estado/monto y dispara correo sin revertir ante fallos", async () => {
    const { repositorio, repoApi, auditorias, estadoAbonos } = crearEntornoEnMemoria();
    const apiSimulada = new ApiBancariaSimulada();
    const servicio = crearServicioAbonos({
      repositorio,
      almacenamiento: new AlmacenamientoDiscoLocal(tmpDir),
      formatoPagos: new FormatoInterbankCsv(),
      apiBancaria: apiSimulada,
      repositorioApiBancaria: repoApi,
      esFondoApiActivo: () => true,
    });

    const notificaciones: DatosNotificacionPagoConfirmado[] = [];
    let simularFalloCorreo = false;

    const servicioWebhook = crearServicioConfirmacionBanco({
      repositorio: repoApi,
      ahora: () => new Date("2026-12-22T01:00:00.000Z"),
      notificarPagoConfirmado: async (datos) => {
        if (simularFalloCorreo) {
          throw new Error("Proveedor de correo no disponible");
        }
        notificaciones.push(datos);
        return { estado: "ENVIADO", error: null };
      },
    });

    // Corrida POR_APROBAR debe rechazarse
    const corrida = await servicio.prepararCorrida(USER_PREPARADOR, {
      fondoId: "fnd-api",
      fecha: "2026-12-31",
      concepto: "Prueba webhook confirmaciones",
      tasaRetencionIr: "5.00",
    });
    const item1 = corrida.items[0]!;
    const item2 = corrida.items[1]!;

    const resNoAprobada = await servicioWebhook.procesarWebhook({
      payload: {
        eventoId: "evt-no-aprobada",
        corridaId: corrida.id,
        itemId: item1.id,
        abonoId: null,
        estado: "PAGADO",
        moneda: "PEN",
        montoNeto: item1.netoAPagar,
        referenciaBanco: "OP-1",
        fechaPagada: new Date("2026-12-31T00:00:00.000Z"),
        motivoRechazo: null,
        proveedor: "simulado",
      },
    });
    expect(resNoAprobada.statusHttp).toBe(409);
    expect(estadoAbonos.get(item1.abonoId)).toBe("PROGRAMADO");

    // Aprobar y enviar por API
    await servicio.aprobarCorrida(USER_APROBADOR, corrida.id);

    // Ítem inexistente -> 404 (nunca crea pagos)
    const res404 = await servicioWebhook.procesarWebhook({
      payload: {
        eventoId: "evt-inexistente",
        corridaId: corrida.id,
        itemId: "itm-fantasma",
        abonoId: null,
        estado: "PAGADO",
        moneda: "PEN",
        montoNeto: null,
        referenciaBanco: null,
        fechaPagada: null,
        motivoRechazo: null,
        proveedor: "simulado",
      },
    });
    expect(res404.statusHttp).toBe(404);

    // Monto distinto -> 409 (nunca cambia montos)
    const resMontoDistinto = await servicioWebhook.procesarWebhook({
      payload: {
        eventoId: "evt-monto-distinto",
        corridaId: corrida.id,
        itemId: item1.id,
        abonoId: null,
        estado: "PAGADO",
        moneda: "PEN",
        montoNeto: item1.netoAPagar.add(new Prisma.Decimal("1.00")),
        referenciaBanco: "OP-DIFF",
        fechaPagada: null,
        motivoRechazo: null,
        proveedor: "simulado",
      },
    });
    expect(resMontoDistinto.statusHttp).toBe(409);
    expect(estadoAbonos.get(item1.abonoId)).toBe("PROGRAMADO");

    // Confirmación válida de item1 -> PAGADA_PARCIAL + correo enviado
    const payloadItem1: PayloadWebhookBanco = {
      eventoId: "evt-ok-1",
      corridaId: corrida.id,
      itemId: item1.id,
      abonoId: item1.abonoId,
      estado: "PAGADO",
      moneda: "PEN",
      montoNeto: item1.netoAPagar,
      referenciaBanco: "OP-1001",
      fechaPagada: new Date("2026-12-31T00:00:00.000Z"),
      motivoRechazo: null,
      proveedor: "simulado",
    };
    const resOk1 = await servicioWebhook.procesarWebhook({ payload: payloadItem1 });
    expect(resOk1.statusHttp).toBe(200);
    expect(resOk1.body.estadoCorrida).toBe("PAGADA_PARCIAL");
    expect(resOk1.body.correoEstado).toBe("ENVIADO");
    expect(estadoAbonos.get(item1.abonoId)).toBe("PAGADO");
    expect(notificaciones).toHaveLength(1);
    expect(notificaciones[0]?.participeUsuarioId).toBe("u-inv-1");

    // Replay del mismo eventoId -> 200 duplicado, no duplica correo
    const resDup = await servicioWebhook.procesarWebhook({ payload: payloadItem1 });
    expect(resDup.statusHttp).toBe(200);
    expect(resDup.body.duplicado).toBe(true);
    expect(notificaciones).toHaveLength(1);

    // Otro eventoId para el mismo ítem ya pagado -> 200 yaPagado, no duplica correo
    const resYaPagado = await servicioWebhook.procesarWebhook({
      payload: { ...payloadItem1, eventoId: "evt-ok-1-otro-id" },
    });
    expect(resYaPagado.statusHttp).toBe(200);
    expect(resYaPagado.body.yaPagado).toBe(true);
    expect(notificaciones).toHaveLength(1);

    // Confirmación válida de item2 con fallo de correo -> NO revierte el pago y registra auditoría
    simularFalloCorreo = true;
    const resOk2 = await servicioWebhook.procesarWebhook({
      payload: {
        eventoId: "evt-ok-2",
        corridaId: corrida.id,
        itemId: item2.id,
        abonoId: null,
        estado: "PAGADO",
        moneda: "PEN",
        montoNeto: item2.netoAPagar,
        referenciaBanco: "OP-1002",
        fechaPagada: new Date("2026-12-31T00:00:00.000Z"),
        motivoRechazo: null,
        proveedor: "simulado",
      },
    });
    expect(resOk2.statusHttp).toBe(200);
    expect(resOk2.body.estadoCorrida).toBe("PAGADA");
    expect(resOk2.body.correoEstado).toBe("FALLIDO");
    expect(estadoAbonos.get(item2.abonoId)).toBe("PAGADO");

    const acciones = auditorias.map((a) => a.action);
    expect(acciones).toContain("PAGO_CONFIRMADO_WEBHOOK_BANCO");
    expect(acciones).toContain("WEBHOOK_BANCO_RECHAZADO");
    expect(acciones).toContain("WEBHOOK_BANCO_ITEM_YA_PAGADO");
    expect(acciones).toContain("CORREO_CONFIRMACION_ABONO_FALLIDO");
  });
});
