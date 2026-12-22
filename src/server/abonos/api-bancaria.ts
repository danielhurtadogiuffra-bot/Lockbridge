import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  CodigoProveedorApiBancaria,
  InstruccionPagoApi,
  PayloadWebhookBanco,
  SolicitudEnvioCorridaApi,
} from "../../integrations/banco";
import {
  calcularEstadoCorridaTrasPago,
  cumpleDobleControl,
  formatearFechaIso,
  inferirTipoDocumento,
  parsearFechaUtc,
} from "../../lib/abonos";
import { formatearFechaCortaCorreo, formatearMonedaCorreo } from "../../lib/correo";
import { servicioCorreo } from "../correo";
import { prisma as prismaCompartido } from "../fondos/prisma";
import type { CorridaPagosDetalleDTO, EventoAuditoriaAbonosInput, ItemCorridaDTO } from "./types";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

const ETIQUETA_TIPO_ABONO: Record<"INTERES" | "CAPITAL" | "DIVIDENDO", string> = {
  INTERES: "Interés",
  CAPITAL: "Devolución de capital",
  DIVIDENDO: "Dividendo",
};

export interface EventoAuditoriaResumen {
  id: string;
  action: string;
  metadata: unknown;
  createdAt: Date;
}

export interface DatosNotificacionPagoConfirmado {
  corridaId: string;
  itemId: string;
  abonoId: string;
  fondoId: string;
  fondoNombre: string;
  participeId: string;
  participeNombre: string;
  participeCorreo: string;
  participeUsuarioId: string | null;
  tipoAbono: "INTERES" | "CAPITAL" | "DIVIDENDO";
  moneda: "PEN" | "USD";
  netoAPagar: Prisma.Decimal;
  fechaPagada: Date;
  referenciaBanco: string | null;
}

export type ResultadoProcesarConfirmacionDb =
  | {
      tipo: "CONFIRMADO";
      eventoId: string;
      corridaId: string;
      itemId: string;
      abonoId: string;
      estadoCorrida: string;
      notificacion: DatosNotificacionPagoConfirmado;
    }
  | {
      tipo: "RECHAZO_REGISTRADO";
      eventoId: string;
      corridaId: string;
      itemId: string;
      abonoId: string;
    }
  | {
      tipo: "DUPLICADO_EVENTO";
      eventoId: string;
      accionPrevia: string;
    }
  | {
      tipo: "DUPLICADO_YA_PAGADO";
      eventoId: string;
      corridaId: string;
      itemId: string;
      abonoId: string;
    }
  | {
      tipo: "RECHAZADO";
      statusHttp: 404 | 409;
      codigo: string;
      error: string;
    };

export interface RepositorioApiBancaria {
  obtenerEventosEnvioApi(corridaId: string): Promise<EventoAuditoriaResumen[]>;
  procesarConfirmacionWebhook(entrada: {
    payload: PayloadWebhookBanco;
    fechaPagadaPorDefecto: Date;
    ahora: Date;
    ipAddress: string | null;
  }): Promise<ResultadoProcesarConfirmacionDb>;
  registrarAuditoria(evento: {
    actorId: string | null;
    actorEmail: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Prisma.InputJsonValue;
    ipAddress?: string | null;
  }): Promise<void>;
}

export type NotificadorPagoConfirmado = (
  datos: DatosNotificacionPagoConfirmado,
  opciones?: { urlBase?: string },
) => Promise<{ estado: "ENVIADO" | "FALLIDO" | "OMITIDO" | "DUPLICADO"; error: string | null }>;

export interface ResultadoWebhookBancoHttp {
  statusHttp: number;
  body: Record<string, unknown>;
}

export function construirClaveIdempotenciaCorrida(corridaId: string): string {
  return `corrida:${corridaId}`;
}

export function construirClaveIdempotenciaItem(corridaId: string, itemId: string): string {
  return `${corridaId}:${itemId}`;
}

function construirReferenciaExterna(corridaId: string, itemId: string): string {
  const hash = createHash("sha256")
    .update(`${corridaId}:${itemId}`, "utf8")
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
  return `LB-${hash}`;
}

export function construirSolicitudEnvioCorridaApi(
  corrida: CorridaPagosDetalleDTO,
  items: readonly ItemCorridaDTO[],
): SolicitudEnvioCorridaApi {
  const instrucciones: InstruccionPagoApi[] = items.map((item) => ({
    claveIdempotencia: construirClaveIdempotenciaItem(corrida.id, item.id),
    corridaId: corrida.id,
    itemId: item.id,
    abonoId: item.abonoId,
    referenciaExterna: construirReferenciaExterna(corrida.id, item.id),
    beneficiario: item.participeNombre,
    tipoDocumento: inferirTipoDocumento(item.participeDocumento),
    documentoReferencia: item.participeDocumento,
    bancoDestino: item.bancoDestino ?? "",
    tipoCuentaDestino: item.tipoCuentaDestino ?? "CORRIENTE",
    monedaCuentaDestino: item.monedaCuentaDestino ?? corrida.moneda,
    numeroCuentaDestino: item.cuentaDestinoNumero ?? "",
    moneda: item.moneda,
    montoNeto: new Prisma.Decimal(item.netoAPagar).toDecimalPlaces(2, MODO_REDONDEO),
    concepto: corrida.concepto,
  }));

  const montoTotalNeto = instrucciones
    .reduce((acc, item) => acc.add(item.montoNeto), CERO)
    .toDecimalPlaces(2, MODO_REDONDEO);

  return {
    corridaId: corrida.id,
    claveIdempotencia: construirClaveIdempotenciaCorrida(corrida.id),
    fondoCodigo: corrida.fondo.codigo,
    fondoNombre: corrida.fondo.nombre,
    fechaPago: corrida.fechaPago,
    concepto: corrida.concepto,
    moneda: corrida.moneda,
    montoTotalNeto,
    instrucciones,
  };
}

/**
 * Extrae las claves de idempotencia y el último lote bancario registrado en `AuditLog`
 * para evitar reenviar instrucciones ya aceptadas por el banco.
 */
export function extraerEstadoEnviosApiDeAuditoria(eventos: readonly EventoAuditoriaResumen[]): {
  clavesEnviadas: Set<string>;
  ultimoIdLoteBanco: string | null;
  ultimoProveedor: CodigoProveedorApiBancaria | null;
} {
  const clavesEnviadas = new Set<string>();
  let ultimoIdLoteBanco: string | null = null;
  let ultimoProveedor: CodigoProveedorApiBancaria | null = null;

  for (const evento of eventos) {
    if (
      evento.action !== "CORRIDA_ENVIADA_API_BANCARIA" &&
      evento.action !== "CORRIDA_ENVIO_API_REINTENTO_OMITIDO"
    ) {
      continue;
    }
    if (!evento.metadata || typeof evento.metadata !== "object") {
      continue;
    }
    const meta = evento.metadata as Record<string, unknown>;
    if (!ultimoIdLoteBanco && typeof meta.idLoteBanco === "string" && meta.idLoteBanco.trim()) {
      ultimoIdLoteBanco = meta.idLoteBanco.trim();
    }
    if (
      !ultimoProveedor &&
      (meta.proveedor === "simulado" || meta.proveedor === "bbva" || meta.proveedor === "interbank")
    ) {
      ultimoProveedor = meta.proveedor;
    }
    if (Array.isArray(meta.instrucciones)) {
      for (const raw of meta.instrucciones) {
        if (!raw || typeof raw !== "object") {
          continue;
        }
        const entry = raw as Record<string, unknown>;
        if (typeof entry.claveIdempotencia === "string" && entry.claveIdempotencia.trim()) {
          clavesEnviadas.add(entry.claveIdempotencia.trim());
        }
      }
    }
  }

  return { clavesEnviadas, ultimoIdLoteBanco, ultimoProveedor };
}

export function fechaHoyLimaUtcApi(ahora: Date = new Date()): Date {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);
  const anio = partes.find((p) => p.type === "year")?.value ?? "2026";
  const mes = partes.find((p) => p.type === "month")?.value ?? "12";
  const dia = partes.find((p) => p.type === "day")?.value ?? "01";
  return parsearFechaUtc(`${anio}-${mes}-${dia}`, "fecha de pago");
}

function crearAuditoriaWebhookRechazado(params: {
  eventoId: string;
  corridaId: string;
  itemId: string | null;
  abonoId: string | null;
  motivo: string;
  ipAddress: string | null;
}): {
  actorId: null;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Prisma.InputJsonValue;
  ipAddress: string | null;
} {
  return {
    actorId: null,
    actorEmail: "banco@webhook",
    action: "WEBHOOK_BANCO_RECHAZADO",
    entityType: "webhook_banco",
    entityId: params.eventoId,
    metadata: {
      eventoId: params.eventoId,
      corridaId: params.corridaId,
      itemId: params.itemId,
      abonoId: params.abonoId,
      motivo: params.motivo,
    },
    ipAddress: params.ipAddress,
  };
}

export function crearMetadataEnvioApi(params: {
  corridaId: string;
  fondoId: string;
  fondoCodigo: string;
  proveedor: CodigoProveedorApiBancaria;
  idLoteBanco: string;
  estadoBanco: string;
  duplicado: boolean;
  moneda: "PEN" | "USD";
  totalNetoBanco: Prisma.Decimal;
  solicitud: SolicitudEnvioCorridaApi;
  instrucciones: readonly {
    itemId: string;
    claveIdempotencia: string;
    referenciaBanco: string | null;
    estado: string;
    duplicado: boolean;
  }[];
}): Prisma.InputJsonValue {
  const abonoPorItem = new Map(params.solicitud.instrucciones.map((i) => [i.itemId, i.abonoId]));
  return {
    corridaId: params.corridaId,
    fondoId: params.fondoId,
    fondoCodigo: params.fondoCodigo,
    proveedor: params.proveedor,
    idLoteBanco: params.idLoteBanco,
    estadoBanco: params.estadoBanco,
    duplicado: params.duplicado,
    moneda: params.moneda,
    totalNetoBanco: params.totalNetoBanco.toDecimalPlaces(2, MODO_REDONDEO).toFixed(2),
    cantidadInstrucciones: params.instrucciones.length,
    instrucciones: params.instrucciones.map((inst) => ({
      itemId: inst.itemId,
      abonoId: abonoPorItem.get(inst.itemId) ?? null,
      claveIdempotencia: inst.claveIdempotencia,
      referenciaBanco: inst.referenciaBanco,
      estado: inst.estado,
      duplicado: inst.duplicado,
    })),
  };
}

export function crearEventoAuditoriaEnvioApiFallido(params: {
  actorId: string;
  actorEmail: string | null;
  corridaId: string;
  fondoId: string;
  fondoCodigo: string;
  proveedor: CodigoProveedorApiBancaria;
  codigoError: string;
  error: string;
  ipAddress: string | null;
}): EventoAuditoriaAbonosInput {
  return {
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    action: "CORRIDA_ENVIO_API_FALLIDO",
    entityType: "corrida_pagos",
    entityId: params.corridaId,
    metadata: {
      corridaId: params.corridaId,
      fondoId: params.fondoId,
      fondoCodigo: params.fondoCodigo,
      proveedor: params.proveedor,
      codigoError: params.codigoError,
      error: params.error.slice(0, 300),
    },
    ipAddress: params.ipAddress,
  };
}

export class RepositorioApiBancariaPrisma implements RepositorioApiBancaria {
  constructor(private readonly db: PrismaClient = prismaCompartido) {}

  async obtenerEventosEnvioApi(corridaId: string): Promise<EventoAuditoriaResumen[]> {
    const filas = await this.db.auditLog.findMany({
      where: {
        entityType: "corrida_pagos",
        entityId: corridaId,
        action: {
          in: ["CORRIDA_ENVIADA_API_BANCARIA", "CORRIDA_ENVIO_API_REINTENTO_OMITIDO"],
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        action: true,
        metadata: true,
        createdAt: true,
      },
    });
    return filas;
  }

  async procesarConfirmacionWebhook(entrada: {
    payload: PayloadWebhookBanco;
    fechaPagadaPorDefecto: Date;
    ahora: Date;
    ipAddress: string | null;
  }): Promise<ResultadoProcesarConfirmacionDb> {
    const { payload } = entrada;

    return this.db.$transaction(async (tx) => {
      // Serializa webhooks concurrentes con el mismo eventoId dentro de PostgreSQL.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`webhook_banco:${payload.eventoId}`}))`;

      const eventoPrevio = await tx.auditLog.findFirst({
        where: {
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          action: {
            in: ["PAGO_CONFIRMADO_WEBHOOK_BANCO", "PAGO_RECHAZADO_WEBHOOK_BANCO"],
          },
        },
        select: { id: true, action: true },
      });

      if (eventoPrevio) {
        return {
          tipo: "DUPLICADO_EVENTO",
          eventoId: payload.eventoId,
          accionPrevia: eventoPrevio.action,
        };
      }

      const corrida = await tx.corridaPagos.findUnique({
        where: { id: payload.corridaId },
        select: {
          id: true,
          fondoId: true,
          estado: true,
          moneda: true,
          preparadoPorId: true,
          aprobadoPorId: true,
          fondo: { select: { nombre: true } },
          items: {
            select: {
              id: true,
              abonoId: true,
              participeId: true,
              moneda: true,
              netoAPagar: true,
              estado: true,
              abono: { select: { tipo: true } },
              participe: {
                select: {
                  id: true,
                  nombre: true,
                  correo: true,
                  usuarioId: true,
                },
              },
            },
          },
        },
      });

      if (!corrida) {
        await tx.auditLog.create({
          data: crearAuditoriaWebhookRechazado({
            eventoId: payload.eventoId,
            corridaId: payload.corridaId,
            itemId: payload.itemId,
            abonoId: payload.abonoId,
            motivo: "corrida_no_encontrada",
            ipAddress: entrada.ipAddress,
          }),
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 404,
          codigo: "CORRIDA_NO_ENCONTRADA",
          error: "No se encontró la corrida de pagos indicada.",
        };
      }

      if (
        !corrida.aprobadoPorId ||
        !cumpleDobleControl(corrida.preparadoPorId, corrida.aprobadoPorId)
      ) {
        await tx.auditLog.create({
          data: crearAuditoriaWebhookRechazado({
            eventoId: payload.eventoId,
            corridaId: corrida.id,
            itemId: payload.itemId,
            abonoId: payload.abonoId,
            motivo: "sin_doble_control",
            ipAddress: entrada.ipAddress,
          }),
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "DOBLE_CONTROL_NO_VERIFICADO",
          error: "La corrida indicada no cumple la aprobación con doble control.",
        };
      }

      const item = corrida.items.find((candidato) => {
        if (payload.itemId && payload.abonoId) {
          return candidato.id === payload.itemId && candidato.abonoId === payload.abonoId;
        }
        if (payload.itemId) {
          return candidato.id === payload.itemId;
        }
        return candidato.abonoId === payload.abonoId;
      });

      if (!item) {
        await tx.auditLog.create({
          data: crearAuditoriaWebhookRechazado({
            eventoId: payload.eventoId,
            corridaId: corrida.id,
            itemId: payload.itemId,
            abonoId: payload.abonoId,
            motivo: "item_no_encontrado",
            ipAddress: entrada.ipAddress,
          }),
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 404,
          codigo: "ITEM_NO_ENCONTRADO",
          error: "No se encontró la instrucción de pago dentro de la corrida indicada.",
        };
      }

      // Serializa confirmaciones concurrentes sobre el mismo ítem con distintos eventoId.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`item_corrida_pago:${item.id}`}))`;

      if (payload.moneda && payload.moneda !== item.moneda) {
        await tx.auditLog.create({
          data: crearAuditoriaWebhookRechazado({
            eventoId: payload.eventoId,
            corridaId: corrida.id,
            itemId: item.id,
            abonoId: item.abonoId,
            motivo: "moneda_no_coincide",
            ipAddress: entrada.ipAddress,
          }),
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "MONEDA_NO_COINCIDE",
          error: "La moneda informada no coincide con la moneda aprobada de la instrucción.",
        };
      }

      if (payload.montoNeto) {
        const netoAprobado = new Prisma.Decimal(item.netoAPagar).toDecimalPlaces(2, MODO_REDONDEO);
        const netoRecibido = new Prisma.Decimal(payload.montoNeto).toDecimalPlaces(
          2,
          MODO_REDONDEO,
        );
        if (!netoRecibido.eq(netoAprobado)) {
          await tx.auditLog.create({
            data: crearAuditoriaWebhookRechazado({
              eventoId: payload.eventoId,
              corridaId: corrida.id,
              itemId: item.id,
              abonoId: item.abonoId,
              motivo: "monto_no_coincide",
              ipAddress: entrada.ipAddress,
            }),
          });
          return {
            tipo: "RECHAZADO",
            statusHttp: 409,
            codigo: "MONTO_NO_COINCIDE",
            error: "El monto informado no coincide con el neto aprobado de la instrucción.",
          };
        }
      }

      if (payload.estado === "PAGADO" && item.estado === "PAGADO") {
        await tx.auditLog.create({
          data: {
            actorId: null,
            actorEmail: "banco@webhook",
            action: "WEBHOOK_BANCO_ITEM_YA_PAGADO",
            entityType: "webhook_banco",
            entityId: payload.eventoId,
            metadata: {
              eventoId: payload.eventoId,
              corridaId: corrida.id,
              itemId: item.id,
              abonoId: item.abonoId,
              referenciaBanco: payload.referenciaBanco,
            },
            ipAddress: entrada.ipAddress,
          },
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
        await tx.auditLog.create({
          data: crearAuditoriaWebhookRechazado({
            eventoId: payload.eventoId,
            corridaId: corrida.id,
            itemId: item.id,
            abonoId: item.abonoId,
            motivo: `estado_corrida_invalido:${corrida.estado}`,
            ipAddress: entrada.ipAddress,
          }),
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "ESTADO_CORRIDA_INVALIDO",
          error: "La corrida debe estar aprobada y enviada al banco para procesar confirmaciones.",
        };
      }

      if (item.estado !== "ENVIADO_BANCO") {
        await tx.auditLog.create({
          data: crearAuditoriaWebhookRechazado({
            eventoId: payload.eventoId,
            corridaId: corrida.id,
            itemId: item.id,
            abonoId: item.abonoId,
            motivo: `estado_item_invalido:${item.estado}`,
            ipAddress: entrada.ipAddress,
          }),
        });
        return {
          tipo: "RECHAZADO",
          statusHttp: 409,
          codigo: "ESTADO_ITEM_INVALIDO",
          error: "La instrucción no está pendiente de confirmación bancaria.",
        };
      }

      if (payload.estado === "RECHAZADO") {
        await tx.auditLog.create({
          data: {
            actorId: null,
            actorEmail: "banco@webhook",
            action: "PAGO_RECHAZADO_WEBHOOK_BANCO",
            entityType: "webhook_banco",
            entityId: payload.eventoId,
            metadata: {
              eventoId: payload.eventoId,
              corridaId: corrida.id,
              fondoId: corrida.fondoId,
              itemId: item.id,
              abonoId: item.abonoId,
              participeId: item.participeId,
              moneda: item.moneda,
              netoAPagar: item.netoAPagar.toFixed(2),
              referenciaBanco: payload.referenciaBanco,
              motivoRechazo: payload.motivoRechazo,
              proveedor: payload.proveedor,
            },
            ipAddress: entrada.ipAddress,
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

      const fechaPagada = payload.fechaPagada ?? entrada.fechaPagadaPorDefecto;

      const actualizacionItem = await tx.itemCorridaPagos.updateMany({
        where: {
          id: item.id,
          corridaId: corrida.id,
          estado: "ENVIADO_BANCO",
        },
        data: {
          estado: "PAGADO",
          fechaPagada,
          pagadoPorId: null,
          pagadoEn: entrada.ahora,
        },
      });

      if (actualizacionItem.count !== 1) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            actorEmail: "banco@webhook",
            action: "WEBHOOK_BANCO_ITEM_YA_PAGADO",
            entityType: "webhook_banco",
            entityId: payload.eventoId,
            metadata: {
              eventoId: payload.eventoId,
              corridaId: corrida.id,
              itemId: item.id,
              abonoId: item.abonoId,
            },
            ipAddress: entrada.ipAddress,
          },
        });
        return {
          tipo: "DUPLICADO_YA_PAGADO",
          eventoId: payload.eventoId,
          corridaId: corrida.id,
          itemId: item.id,
          abonoId: item.abonoId,
        };
      }

      await tx.abono.update({
        where: { id: item.abonoId },
        data: {
          estado: "PAGADO",
          fechaPagada,
        },
      });

      const nuevosEstados = corrida.items.map((candidato) =>
        candidato.id === item.id ? "PAGADO" : candidato.estado,
      );
      const nuevoEstadoCorrida = calcularEstadoCorridaTrasPago(nuevosEstados);

      await tx.corridaPagos.update({
        where: { id: corrida.id },
        data: { estado: nuevoEstadoCorrida },
      });

      await tx.auditLog.create({
        data: {
          actorId: null,
          actorEmail: "banco@webhook",
          action: "PAGO_CONFIRMADO_WEBHOOK_BANCO",
          entityType: "webhook_banco",
          entityId: payload.eventoId,
          metadata: {
            eventoId: payload.eventoId,
            corridaId: corrida.id,
            fondoId: corrida.fondoId,
            itemId: item.id,
            abonoId: item.abonoId,
            participeId: item.participeId,
            moneda: item.moneda,
            netoAPagar: item.netoAPagar.toFixed(2),
            fechaPagada: formatearFechaIso(fechaPagada),
            referenciaBanco: payload.referenciaBanco,
            proveedor: payload.proveedor,
            estadoCorridaResultante: nuevoEstadoCorrida,
          },
          ipAddress: entrada.ipAddress,
        },
      });

      return {
        tipo: "CONFIRMADO",
        eventoId: payload.eventoId,
        corridaId: corrida.id,
        itemId: item.id,
        abonoId: item.abonoId,
        estadoCorrida: nuevoEstadoCorrida,
        notificacion: {
          corridaId: corrida.id,
          itemId: item.id,
          abonoId: item.abonoId,
          fondoId: corrida.fondoId,
          fondoNombre: corrida.fondo.nombre,
          participeId: item.participe.id,
          participeNombre: item.participe.nombre,
          participeCorreo: item.participe.correo,
          participeUsuarioId: item.participe.usuarioId,
          tipoAbono: item.abono.tipo,
          moneda: item.moneda,
          netoAPagar: item.netoAPagar,
          fechaPagada,
          referenciaBanco: payload.referenciaBanco,
        },
      };
    });
  }

  async registrarAuditoria(evento: {
    actorId: string | null;
    actorEmail: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Prisma.InputJsonValue;
    ipAddress?: string | null;
  }): Promise<void> {
    await this.db.auditLog.create({
      data: {
        actorId: evento.actorId,
        actorEmail: evento.actorEmail,
        action: evento.action,
        entityType: evento.entityType,
        entityId: evento.entityId,
        metadata: evento.metadata,
        ipAddress: evento.ipAddress ?? null,
      },
    });
  }
}

/**
 * Envía el correo `CONFIRMACION_ABONO` reutilizando el servicio del paquete 14.
 * Usa la misma clave de idempotencia que el cron diario para evitar duplicados.
 */
export const notificarConfirmacionAbonoPorCorreo: NotificadorPagoConfirmado = async (
  datos,
  opciones,
) => {
  const resultado = await servicioCorreo.enviarCorreoPlantilla({
    plantilla: "CONFIRMACION_ABONO",
    destinatario: datos.participeCorreo,
    datos: {
      nombre: datos.participeNombre,
      fondoNombre: datos.fondoNombre,
      fechaPagada: formatearFechaCortaCorreo(datos.fechaPagada),
      tipoAbonoLabel: ETIQUETA_TIPO_ABONO[datos.tipoAbono],
      montoTexto: formatearMonedaCorreo(datos.netoAPagar.toFixed(2), datos.moneda),
      rutaPortal: "/inversionista",
    },
    urlBase: opciones?.urlBase,
    claveIdempotencia: `CONFIRMACION_ABONO:${datos.abonoId}:${datos.participeId}`,
    participeId: datos.participeId,
    usuarioId: datos.participeUsuarioId,
    fondoId: datos.fondoId,
  });

  return {
    estado: resultado.estado,
    error: resultado.error,
  };
};

export function crearServicioConfirmacionBanco(deps: {
  repositorio: RepositorioApiBancaria;
  notificarPagoConfirmado: NotificadorPagoConfirmado;
  ahora?: () => Date;
}) {
  const obtenerAhora = deps.ahora ?? (() => new Date());

  return {
    async procesarWebhook(entrada: {
      payload: PayloadWebhookBanco;
      ipAddress?: string | null;
      urlBase?: string;
    }): Promise<ResultadoWebhookBancoHttp> {
      const ahora = obtenerAhora();
      const resultado = await deps.repositorio.procesarConfirmacionWebhook({
        payload: entrada.payload,
        fechaPagadaPorDefecto: fechaHoyLimaUtcApi(ahora),
        ahora,
        ipAddress: entrada.ipAddress ?? null,
      });

      if (resultado.tipo === "RECHAZADO") {
        return {
          statusHttp: resultado.statusHttp,
          body: { error: resultado.error, codigo: resultado.codigo },
        };
      }

      if (resultado.tipo === "DUPLICADO_EVENTO") {
        return {
          statusHttp: 200,
          body: {
            ok: true,
            duplicado: true,
            eventoId: resultado.eventoId,
          },
        };
      }

      if (resultado.tipo === "DUPLICADO_YA_PAGADO") {
        return {
          statusHttp: 200,
          body: {
            ok: true,
            duplicado: true,
            yaPagado: true,
            eventoId: resultado.eventoId,
            corridaId: resultado.corridaId,
            itemId: resultado.itemId,
          },
        };
      }

      if (resultado.tipo === "RECHAZO_REGISTRADO") {
        return {
          statusHttp: 200,
          body: {
            ok: true,
            procesado: true,
            duplicado: false,
            estado: "RECHAZADO",
            eventoId: resultado.eventoId,
            corridaId: resultado.corridaId,
            itemId: resultado.itemId,
          },
        };
      }

      // El pago ya quedó confirmado en base de datos; cualquier fallo de correo solo se audita.
      let correoEstado: "ENVIADO" | "FALLIDO" | "OMITIDO" | "DUPLICADO" = "FALLIDO";
      try {
        const envio = await deps.notificarPagoConfirmado(resultado.notificacion, {
          urlBase: entrada.urlBase,
        });
        correoEstado = envio.estado;
        if (envio.estado === "FALLIDO") {
          await deps.repositorio
            .registrarAuditoria({
              actorId: null,
              actorEmail: "banco@webhook",
              action: "CORREO_CONFIRMACION_ABONO_FALLIDO",
              entityType: "item_corrida_pagos",
              entityId: resultado.itemId,
              metadata: {
                eventoId: resultado.eventoId,
                corridaId: resultado.corridaId,
                abonoId: resultado.abonoId,
                error: (envio.error ?? "Error al enviar correo de confirmación.").slice(0, 300),
              },
              ipAddress: entrada.ipAddress ?? null,
            })
            .catch(() => undefined);
        }
      } catch (error) {
        const detalle =
          error instanceof Error ? error.message : "Error inesperado al enviar correo.";
        await deps.repositorio
          .registrarAuditoria({
            actorId: null,
            actorEmail: "banco@webhook",
            action: "CORREO_CONFIRMACION_ABONO_FALLIDO",
            entityType: "item_corrida_pagos",
            entityId: resultado.itemId,
            metadata: {
              eventoId: resultado.eventoId,
              corridaId: resultado.corridaId,
              abonoId: resultado.abonoId,
              error: detalle.slice(0, 300),
            },
            ipAddress: entrada.ipAddress ?? null,
          })
          .catch(() => undefined);
      }

      return {
        statusHttp: 200,
        body: {
          ok: true,
          procesado: true,
          duplicado: false,
          estado: "PAGADO",
          eventoId: resultado.eventoId,
          corridaId: resultado.corridaId,
          itemId: resultado.itemId,
          abonoId: resultado.abonoId,
          estadoCorrida: resultado.estadoCorrida,
          correoEstado,
        },
      };
    },
  };
}

export const repositorioApiBancaria = new RepositorioApiBancariaPrisma();

export const servicioConfirmacionBanco = crearServicioConfirmacionBanco({
  repositorio: repositorioApiBancaria,
  notificarPagoConfirmado: notificarConfirmacionAbonoPorCorreo,
});
