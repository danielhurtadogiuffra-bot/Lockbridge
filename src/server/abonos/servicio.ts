import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import {
  ErrorFormatoPagosMasivos,
  esFondoActivoApiBancaria,
  obtenerApiBancaria,
  obtenerFormatoPagosMasivosPorDefecto,
} from "../../integrations/banco";
import {
  calcularEstadoCorridaTrasPago,
  calcularRetencionIr,
  calcularTotalesCorrida,
  cumpleDobleControl,
  enmascararCuentaBancaria,
  ErrorAbonos,
  formatearFechaIso,
  inferirTipoDocumento,
  parsearFechaUtc,
  validarConceptoCorrida,
  validarCuentaAbonoParticipe,
  validarMotivoAnulacion,
  validarMotivoManual,
  validarTasaRetencionIr,
} from "../../lib/abonos";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  construirClaveIdempotenciaItem,
  construirSolicitudEnvioCorridaApi,
  crearEventoAuditoriaEnvioApiFallido,
  crearMetadataEnvioApi,
  extraerEstadoEnviosApiDeAuditoria,
  repositorioApiBancaria,
} from "./api-bancaria";
import { RepositorioAbonosPrisma } from "./repositorio-prisma";
import type {
  CorridaPagosDetalleDTO,
  CorridaPagosResumenDTO,
  DependenciasAbonos,
  FondoAbonosDTO,
  GrupoVencimientoDTO,
  ItemCorridaDTO,
  ParticipeCuentaDTO,
  PreviewCorridaDTO,
  PreviewItemCorridaDTO,
  ResultadoDescargaArchivoCorrida,
} from "./types";

const CERO = new Prisma.Decimal(0);

function exigirGestorBackoffice(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorAbonos("Debes iniciar sesión para continuar.", "AUTENTICACION_REQUERIDA", 401);
  }
  const esGestor = usuario.rol === "ADMIN" || usuario.rol === "BACKOFFICE";
  if (!esGestor || !puede(usuario, "portal:backoffice")) {
    throw new ErrorAbonos(
      "No tienes permiso para gestionar abonos y corridas de pago.",
      "PERMISO_DENEGADO",
      403,
    );
  }
  return usuario;
}

function exigirGestionFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  const actor = exigirGestorBackoffice(usuario);
  if (!puede(actor, "fondo:administrar", fondoId)) {
    throw new ErrorAbonos(
      "No tienes permiso para gestionar abonos de este fondo.",
      "PERMISO_DENEGADO",
      403,
    );
  }
  return actor;
}

function obtenerFondosPermitidos(usuario: UsuarioAcceso): string[] | undefined {
  if (usuario.rol === "ADMIN") {
    return undefined;
  }
  const ids = new Set<string>();
  for (const asignacion of usuario.asignaciones) {
    if (
      (asignacion.rol === "BACKOFFICE" || asignacion.rol === "ADMIN") &&
      puede(usuario, "fondo:administrar", asignacion.fondoId)
    ) {
      ids.add(asignacion.fondoId);
    }
  }
  return Array.from(ids);
}

function evaluarCuentaDestinoItem(
  monedaCorrida: "PEN" | "USD",
  cuenta: {
    bancoDestino: string | null;
    tipoCuentaDestino: string | null;
    monedaCuentaDestino: string | null;
    cuentaDestinoNumero: string | null;
  },
): { valida: boolean; motivo: string | null } {
  if (
    !cuenta.bancoDestino?.trim() ||
    !cuenta.tipoCuentaDestino ||
    !cuenta.monedaCuentaDestino ||
    !cuenta.cuentaDestinoNumero?.trim()
  ) {
    return { valida: false, motivo: "Falta registrar la cuenta bancaria de abono." };
  }
  if (cuenta.monedaCuentaDestino !== monedaCorrida) {
    return {
      valida: false,
      motivo: `La cuenta está en ${cuenta.monedaCuentaDestino} y la corrida es en ${monedaCorrida}.`,
    };
  }
  return { valida: true, motivo: null };
}

function fechaHoyLimaUtc(): Date {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const anio = partes.find((p) => p.type === "year")?.value ?? "2026";
  const mes = partes.find((p) => p.type === "month")?.value ?? "12";
  const dia = partes.find((p) => p.type === "day")?.value ?? "01";
  return parsearFechaUtc(`${anio}-${mes}-${dia}`, "fecha de pago");
}

function sanitizarClaveSegmento(valor: string): string {
  const limpio = valor.replace(/[^a-zA-Z0-9._-]/g, "");
  if (!limpio || limpio === "." || limpio === "..") {
    throw new ErrorAbonos("Identificador de archivo inválido.", "CLAVE_ARCHIVO_INVALIDA", 400);
  }
  return limpio;
}

export function crearServicioAbonos(deps: DependenciasAbonos) {
  const obtenerAhora = deps.ahora ?? (() => new Date());

  return {
    async listarFondos(usuario: UsuarioAcceso | null | undefined): Promise<FondoAbonosDTO[]> {
      const actor = exigirGestorBackoffice(usuario);
      const fondosIds = obtenerFondosPermitidos(actor);
      return deps.repositorio.listarFondos(fondosIds);
    },

    async obtenerResumenPortal(usuario: UsuarioAcceso | null | undefined): Promise<{
      fondos: FondoAbonosDTO[];
      corridas: CorridaPagosResumenDTO[];
      gruposVencimiento: GrupoVencimientoDTO[];
      participes: ParticipeCuentaDTO[];
    }> {
      const actor = exigirGestorBackoffice(usuario);
      const fondosIds = obtenerFondosPermitidos(actor);
      const [fondos, corridas, gruposVencimiento, participes] = await Promise.all([
        deps.repositorio.listarFondos(fondosIds),
        deps.repositorio.listarCorridas(fondosIds),
        deps.repositorio.listarGruposVencimiento(fondosIds),
        deps.repositorio.listarParticipesCuentas(fondosIds),
      ]);

      return { fondos, corridas, gruposVencimiento, participes };
    },

    async listarCorridas(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<CorridaPagosResumenDTO[]> {
      const actor = exigirGestorBackoffice(usuario);
      const fondosIds = obtenerFondosPermitidos(actor);
      return deps.repositorio.listarCorridas(fondosIds);
    },

    async obtenerCorrida(
      usuario: UsuarioAcceso | null | undefined,
      corridaId: string,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);
      return corrida;
    },

    async previsualizarCorrida(
      usuario: UsuarioAcceso | null | undefined,
      entrada: {
        fondoId: string;
        fecha: string;
        tasaRetencionIr?: string | null;
      },
    ): Promise<PreviewCorridaDTO> {
      const actor = exigirGestionFondo(usuario, entrada.fondoId);
      void actor;
      const fondo = await deps.repositorio.obtenerFondo(entrada.fondoId);
      if (!fondo) {
        throw new ErrorAbonos("No se encontró el fondo seleccionado.", "FONDO_NO_ENCONTRADO", 404);
      }

      const fechaPago = parsearFechaUtc(entrada.fecha, "fecha de pago");
      const tasa = validarTasaRetencionIr(entrada.tasaRetencionIr);
      const elegibles = await deps.repositorio.listarAbonosElegibles(fondo.id, fechaPago);

      const items: PreviewItemCorridaDTO[] = [];
      let cantidadSinCuentaValida = 0;

      for (const abono of elegibles) {
        if (abono.moneda !== fondo.moneda) {
          throw new ErrorAbonos(
            `Se detectó un abono en ${abono.moneda} dentro de un fondo en ${fondo.moneda}. No se pueden mezclar monedas en la misma corrida.`,
            "MONEDA_MIXTA",
            400,
          );
        }

        const calculo = calcularRetencionIr({
          rendimientoBruto: abono.rendimientoBruto,
          tasaRetencionIr: tasa,
        });
        const evalCuenta = evaluarCuentaDestinoItem(fondo.moneda, {
          bancoDestino: abono.bancoAbono,
          tipoCuentaDestino: abono.tipoCuentaAbono,
          monedaCuentaDestino: abono.monedaCuentaAbono,
          cuentaDestinoNumero: abono.numeroCuentaAbono,
        });
        if (!evalCuenta.valida) {
          cantidadSinCuentaValida += 1;
        }

        items.push({
          abonoId: abono.abonoId,
          participeId: abono.participeId,
          participeNombre: abono.participeNombre,
          participeDocumento: abono.participeDocumento,
          tipoAbono: abono.tipoAbono,
          moneda: abono.moneda,
          aporte: abono.aporte.toFixed(2),
          rendimientoBruto: calculo.rendimientoBruto.toFixed(2),
          retencionIr: calculo.retencionIr.toFixed(2),
          netoAPagar: calculo.netoAPagar.toFixed(2),
          cuentaEnmascarada: abono.cuentaEnmascarada,
          bancoDestino: abono.bancoAbono,
          tipoCuentaDestino: abono.tipoCuentaAbono,
          monedaCuentaDestino: abono.monedaCuentaAbono,
          cuentaLista: evalCuenta.valida,
          motivoCuenta: evalCuenta.motivo,
        });
      }

      const totales = calcularTotalesCorrida(
        fondo.moneda,
        items.map((item) => ({
          moneda: item.moneda,
          rendimientoBruto: item.rendimientoBruto,
          retencionIr: item.retencionIr,
          netoAPagar: item.netoAPagar,
          estado: "PENDIENTE",
        })),
      );

      return {
        fondo,
        fechaPago: formatearFechaIso(fechaPago),
        tasaRetencionIr: tasa.toFixed(2),
        moneda: fondo.moneda,
        items,
        totalBruto: totales.totalBruto.toFixed(2),
        totalRetencionIr: totales.totalRetencionIr.toFixed(2),
        totalNeto: totales.totalNeto.toFixed(2),
        cantidadSinCuentaValida,
      };
    },

    async prepararCorrida(
      usuario: UsuarioAcceso | null | undefined,
      entrada: {
        fondoId: string;
        fecha: string;
        concepto: string;
        tasaRetencionIr?: string | null;
      },
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestionFondo(usuario, entrada.fondoId);
      const fondo = await deps.repositorio.obtenerFondo(entrada.fondoId);
      if (!fondo) {
        throw new ErrorAbonos("No se encontró el fondo seleccionado.", "FONDO_NO_ENCONTRADO", 404);
      }

      const fechaPago = parsearFechaUtc(entrada.fecha, "fecha de pago");
      const concepto = validarConceptoCorrida(entrada.concepto);
      const tasa = validarTasaRetencionIr(entrada.tasaRetencionIr);
      const elegibles = await deps.repositorio.listarAbonosElegibles(fondo.id, fechaPago);

      if (elegibles.length === 0) {
        throw new ErrorAbonos(
          "No hay abonos programados pendientes para el fondo y la fecha seleccionados.",
          "SIN_ABONOS_ELEGIBLES",
          400,
        );
      }

      const itemsCrear = elegibles.map((abono) => {
        if (abono.moneda !== fondo.moneda) {
          throw new ErrorAbonos(
            `No se pueden mezclar monedas en una misma corrida (${fondo.moneda} y ${abono.moneda}).`,
            "MONEDA_MIXTA",
            400,
          );
        }
        const calculo = calcularRetencionIr({
          rendimientoBruto: abono.rendimientoBruto,
          tasaRetencionIr: tasa,
        });
        return {
          abonoId: abono.abonoId,
          participeId: abono.participeId,
          moneda: abono.moneda,
          aporte: abono.aporte,
          rendimientoBruto: calculo.rendimientoBruto,
          retencionIr: calculo.retencionIr,
          netoAPagar: calculo.netoAPagar,
          bancoDestino: abono.bancoAbono,
          tipoCuentaDestino: abono.tipoCuentaAbono,
          monedaCuentaDestino: abono.monedaCuentaAbono,
          cuentaDestinoNumero: abono.numeroCuentaAbono,
          cuentaDestinoEnmascarada: abono.cuentaEnmascarada,
        };
      });

      const totales = calcularTotalesCorrida(
        fondo.moneda,
        itemsCrear.map((item) => ({
          moneda: item.moneda,
          rendimientoBruto: item.rendimientoBruto,
          retencionIr: item.retencionIr,
          netoAPagar: item.netoAPagar,
          estado: "PENDIENTE",
        })),
      );

      return deps.repositorio.crearCorrida(
        {
          fondoId: fondo.id,
          fechaPago,
          concepto,
          moneda: fondo.moneda,
          tasaRetencionIr: tasa,
          totalBruto: totales.totalBruto,
          totalRetencionIr: totales.totalRetencionIr,
          totalNeto: totales.totalNeto,
          cantidadItems: totales.cantidadItems,
          cantidadBanco: totales.cantidadBanco,
          cantidadManuales: totales.cantidadManuales,
          bancoFormato: deps.formatoPagos.codigoFormato,
          preparadoPorId: actor.id,
          preparadoPorCorreo: actor.email ?? "",
          items: itemsCrear,
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_PAGOS_PREPARADA",
          entityType: "corrida_pagos",
          metadata: {
            fondoId: fondo.id,
            fechaPago: formatearFechaIso(fechaPago),
            concepto,
            moneda: fondo.moneda,
            tasaRetencionIr: tasa.toFixed(2),
            cantidadItems: totales.cantidadItems,
            totalBruto: totales.totalBruto.toFixed(2),
            totalRetencionIr: totales.totalRetencionIr.toFixed(2),
            totalNeto: totales.totalNeto.toFixed(2),
          },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async aprobarCorrida(
      usuario: UsuarioAcceso | null | undefined,
      corridaId: string,
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (corrida.estado !== "POR_APROBAR") {
        throw new ErrorAbonos(
          "Solo se puede aprobar una corrida que esté en estado Por aprobar.",
          "ESTADO_CORRIDA_INVALIDO",
          400,
        );
      }

      if (!cumpleDobleControl(corrida.preparadoPorId, actor.id)) {
        throw new ErrorAbonos(
          "Por doble control, quien prepara la corrida no puede aprobarla.",
          "DOBLE_CONTROL_REQUERIDO",
          403,
        );
      }

      for (const item of corrida.items) {
        if (item.moneda !== corrida.moneda) {
          throw new ErrorAbonos(
            `No se pueden mezclar monedas en la misma corrida (${corrida.moneda} y ${item.moneda}).`,
            "MONEDA_MIXTA",
            400,
          );
        }
      }

      const itemsBanco: ItemCorridaDTO[] = [];
      const itemsManuales: ItemCorridaDTO[] = [];
      for (const item of corrida.items) {
        if (item.estado === "MANUAL") {
          itemsManuales.push(item);
        } else if (item.estado === "PENDIENTE") {
          itemsBanco.push(item);
        }
      }

      const sinCuenta: string[] = [];
      const monedaDistinta: string[] = [];
      for (const item of itemsBanco) {
        const evaluacion = evaluarCuentaDestinoItem(corrida.moneda, item);
        if (!evaluacion.valida) {
          if (item.monedaCuentaDestino && item.monedaCuentaDestino !== corrida.moneda) {
            monedaDistinta.push(`${item.participeNombre} (${item.monedaCuentaDestino})`);
          } else {
            sinCuenta.push(item.participeNombre);
          }
        }
      }

      if (monedaDistinta.length > 0) {
        throw new ErrorAbonos(
          `Hay cuentas destino en otra moneda: ${monedaDistinta.slice(0, 3).join(", ")}${monedaDistinta.length > 3 ? ` y ${monedaDistinta.length - 3} más` : ""}. Actualízalas o pásalas a manual antes de aprobar.`,
          "CUENTA_MONEDA_DISTINTA",
          400,
        );
      }

      if (sinCuenta.length > 0) {
        throw new ErrorAbonos(
          `Falta cuenta bancaria de abono para: ${sinCuenta.slice(0, 3).join(", ")}${sinCuenta.length > 3 ? ` y ${sinCuenta.length - 3} más` : ""}. Regístrala o usa "Pasar a manual" antes de aprobar.`,
          "CUENTAS_INCOMPLETAS",
          400,
        );
      }

      const esFondoApiActivo = deps.esFondoApiActivo ?? esFondoActivoApiBancaria;
      const usarApiBancaria = itemsBanco.length > 0 && esFondoApiActivo(corrida.fondo.codigo);

      let archivoClave: string | null = null;
      let archivoNombre: string | null = null;
      let archivoMimeType: string | null = null;
      let archivoHashSha256: string | null = null;
      let archivoTamanoBytes: number | null = null;
      let totalNetoBanco = CERO;
      let bancoFormato = deps.formatoPagos.codigoFormato;
      let eventoEnvioApiPosterior: {
        action: "CORRIDA_ENVIADA_API_BANCARIA" | "CORRIDA_ENVIO_API_REINTENTO_OMITIDO";
        metadata: Prisma.InputJsonValue;
      } | null = null;

      if (usarApiBancaria) {
        const api = deps.apiBancaria ?? obtenerApiBancaria();
        const repoApi = deps.repositorioApiBancaria ?? repositorioApiBancaria;
        bancoFormato = `API_${api.proveedor.toUpperCase()}`;
        totalNetoBanco = itemsBanco.reduce((acc, item) => acc.add(item.netoAPagar), CERO);

        const eventosPrevios = await repoApi.obtenerEventosEnvioApi(corrida.id);
        const estadoPrevio = extraerEstadoEnviosApiDeAuditoria(eventosPrevios);
        const itemsPendientes = itemsBanco.filter(
          (item) =>
            !estadoPrevio.clavesEnviadas.has(construirClaveIdempotenciaItem(corrida.id, item.id)),
        );

        if (itemsPendientes.length === 0) {
          bancoFormato = `API_${(estadoPrevio.ultimoProveedor ?? api.proveedor).toUpperCase()}`;
          eventoEnvioApiPosterior = {
            action: "CORRIDA_ENVIO_API_REINTENTO_OMITIDO",
            metadata: {
              corridaId: corrida.id,
              fondoId: corrida.fondoId,
              fondoCodigo: corrida.fondo.codigo,
              proveedor: estadoPrevio.ultimoProveedor ?? api.proveedor,
              idLoteBanco: estadoPrevio.ultimoIdLoteBanco,
              cantidadOmitidas: itemsBanco.length,
              motivo: "instrucciones_ya_enviadas",
            },
          };
        } else {
          const solicitud = construirSolicitudEnvioCorridaApi(corrida, itemsPendientes);
          const envio = await api.enviarCorrida(solicitud);
          if (!envio.ok) {
            await deps.repositorio.registrarAuditoria(
              crearEventoAuditoriaEnvioApiFallido({
                actorId: actor.id,
                actorEmail: actor.email ?? null,
                corridaId: corrida.id,
                fondoId: corrida.fondoId,
                fondoCodigo: corrida.fondo.codigo,
                proveedor: envio.proveedor,
                codigoError: envio.codigoError,
                error: envio.error,
                ipAddress: ipAddress ?? null,
              }),
            );
            const statusHttp =
              envio.codigoError === "PROVEEDOR_NO_CONFIGURADO" ||
              envio.codigoError === "INTEGRACION_PENDIENTE"
                ? 503
                : envio.codigoError === "MONEDA_INVALIDA" ||
                    envio.codigoError === "MONEDA_MIXTA" ||
                    envio.codigoError === "CUENTA_MONEDA_DISTINTA" ||
                    envio.codigoError === "CUENTA_INCOMPLETA" ||
                    envio.codigoError === "MONTO_INVALIDO" ||
                    envio.codigoError === "MONTO_TOTAL_NO_COINCIDE" ||
                    envio.codigoError === "LOTE_VACIO"
                  ? 400
                  : 502;
            throw new ErrorAbonos(envio.error, envio.codigoError, statusHttp);
          }

          bancoFormato = `API_${envio.proveedor.toUpperCase()}`;
          eventoEnvioApiPosterior = {
            action: envio.duplicado
              ? "CORRIDA_ENVIO_API_REINTENTO_OMITIDO"
              : "CORRIDA_ENVIADA_API_BANCARIA",
            metadata: crearMetadataEnvioApi({
              corridaId: corrida.id,
              fondoId: corrida.fondoId,
              fondoCodigo: corrida.fondo.codigo,
              proveedor: envio.proveedor,
              idLoteBanco: envio.idLoteBanco,
              estadoBanco: envio.estado,
              duplicado: envio.duplicado,
              moneda: corrida.moneda,
              totalNetoBanco: solicitud.montoTotalNeto,
              solicitud,
              instrucciones: envio.instrucciones,
            }),
          };
        }
      } else if (itemsBanco.length > 0) {
        let archivoGenerado;
        try {
          archivoGenerado = deps.formatoPagos.generar({
            corridaId: corrida.id,
            codigoFondo: corrida.fondo.codigo,
            nombreFondo: corrida.fondo.nombre,
            fechaPago: corrida.fechaPago,
            concepto: corrida.concepto,
            moneda: corrida.moneda,
            instrucciones: itemsBanco.map((item) => ({
              abonoId: item.abonoId,
              beneficiario: item.participeNombre,
              documentoReferencia: item.participeDocumento,
              tipoDocumento: inferirTipoDocumento(item.participeDocumento),
              bancoDestino: item.bancoDestino ?? "",
              tipoCuentaDestino: item.tipoCuentaDestino ?? "CORRIENTE",
              monedaCuentaDestino: item.monedaCuentaDestino ?? corrida.moneda,
              numeroCuentaDestino: item.cuentaDestinoNumero ?? "",
              moneda: item.moneda,
              montoNeto: item.netoAPagar,
              referenciaPago: `${corrida.concepto} (${item.abonoId})`,
            })),
          });
        } catch (error) {
          if (error instanceof ErrorFormatoPagosMasivos) {
            throw new ErrorAbonos(error.message, error.codigo, 400);
          }
          throw error;
        }

        const clave = [
          "pagos-masivos",
          sanitizarClaveSegmento(corrida.fondoId),
          sanitizarClaveSegmento(corrida.id),
          sanitizarClaveSegmento(archivoGenerado.nombreArchivo),
        ].join("/");

        const guardado = await deps.almacenamiento.guardar(
          clave,
          archivoGenerado.contenido,
          archivoGenerado.mimeType,
        );

        archivoClave = guardado.clave;
        archivoNombre = archivoGenerado.nombreArchivo;
        archivoMimeType = guardado.contentType;
        archivoHashSha256 = archivoGenerado.hashSha256;
        archivoTamanoBytes = guardado.tamanoBytes;
        totalNetoBanco = archivoGenerado.montoTotal;
      }

      const ahora = obtenerAhora();
      const aprobada = await deps.repositorio.aprobarCorrida(
        {
          corridaId: corrida.id,
          aprobadoPorId: actor.id,
          aprobadoPorCorreo: actor.email ?? "",
          aprobadoEn: ahora,
          cantidadBanco: itemsBanco.length,
          cantidadManuales: itemsManuales.length,
          bancoFormato,
          archivoClave,
          archivoNombre,
          archivoMimeType,
          archivoHashSha256,
          archivoTamanoBytes,
          itemIdsBanco: itemsBanco.map((i) => i.id),
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_PAGOS_APROBADA",
          entityType: "corrida_pagos",
          entityId: corrida.id,
          metadata: {
            fondoId: corrida.fondoId,
            moneda: corrida.moneda,
            preparadoPorId: corrida.preparadoPorId,
            aprobadoPorId: actor.id,
            cantidadBanco: itemsBanco.length,
            cantidadManuales: itemsManuales.length,
            totalNetoBanco: totalNetoBanco.toFixed(2),
            bancoFormato,
            canalPago: usarApiBancaria ? "API_BANCARIA" : "ARCHIVO_MASIVO",
            archivoNombre,
            archivoHashSha256,
          },
          ipAddress: ipAddress ?? null,
        },
      );

      if (eventoEnvioApiPosterior) {
        await deps.repositorio.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: eventoEnvioApiPosterior.action,
          entityType: "corrida_pagos",
          entityId: corrida.id,
          metadata: eventoEnvioApiPosterior.metadata,
          ipAddress: ipAddress ?? null,
        });
      }

      return aprobada;
    },

    async anularCorrida(
      usuario: UsuarioAcceso | null | undefined,
      corridaId: string,
      motivoCrudo: string,
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (corrida.estado !== "POR_APROBAR") {
        throw new ErrorAbonos(
          "Solo se puede anular una corrida que aún está por aprobar.",
          "ESTADO_CORRIDA_INVALIDO",
          400,
        );
      }
      const motivo = validarMotivoAnulacion(motivoCrudo);

      return deps.repositorio.anularCorrida(corrida.id, {
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "CORRIDA_PAGOS_ANULADA",
        entityType: "corrida_pagos",
        entityId: corrida.id,
        metadata: {
          fondoId: corrida.fondoId,
          moneda: corrida.moneda,
          motivo,
        },
        ipAddress: ipAddress ?? null,
      });
    },

    async pasarItemAManual(
      usuario: UsuarioAcceso | null | undefined,
      entrada: { corridaId: string; itemId: string; motivo: string },
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(entrada.corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (corrida.estado === "ANULADA" || corrida.estado === "PAGADA") {
        throw new ErrorAbonos(
          "No se puede modificar un abono en una corrida anulada o totalmente pagada.",
          "ESTADO_CORRIDA_INVALIDO",
          400,
        );
      }

      const item = corrida.items.find((i) => i.id === entrada.itemId);
      if (!item) {
        throw new ErrorAbonos(
          "No se encontró el abono en esta corrida.",
          "ITEM_NO_ENCONTRADO",
          404,
        );
      }
      if (item.estado === "PAGADO") {
        throw new ErrorAbonos(
          "Un abono ya pagado no puede pasarse a manual.",
          "ESTADO_ITEM_INVALIDO",
          400,
        );
      }
      if (item.estado === "MANUAL") {
        throw new ErrorAbonos("Este abono ya está en modo manual.", "ESTADO_ITEM_INVALIDO", 400);
      }

      const motivoManual = validarMotivoManual(entrada.motivo);

      return deps.repositorio.marcarItemManual(
        {
          corridaId: corrida.id,
          itemId: item.id,
          motivoManual,
          actorId: actor.id,
          ahora: obtenerAhora(),
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_ITEM_MANUAL",
          entityType: "item_corrida_pagos",
          entityId: item.id,
          metadata: {
            corridaId: corrida.id,
            abonoId: item.abonoId,
            participeId: item.participeId,
            motivo: motivoManual,
            estadoPrevio: item.estado,
          },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async restaurarItemABanco(
      usuario: UsuarioAcceso | null | undefined,
      entrada: { corridaId: string; itemId: string },
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(entrada.corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (corrida.estado !== "POR_APROBAR") {
        throw new ErrorAbonos(
          "Solo puedes regresar un abono al archivo bancario antes de aprobar la corrida.",
          "ESTADO_CORRIDA_INVALIDO",
          400,
        );
      }

      const item = corrida.items.find((i) => i.id === entrada.itemId);
      if (!item || item.estado !== "MANUAL") {
        throw new ErrorAbonos(
          "El abono indicado no está en modo manual dentro de esta corrida.",
          "ESTADO_ITEM_INVALIDO",
          400,
        );
      }

      return deps.repositorio.restaurarItemABanco(
        { corridaId: corrida.id, itemId: item.id },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_ITEM_BANCO_RESTAURADO",
          entityType: "item_corrida_pagos",
          entityId: item.id,
          metadata: {
            corridaId: corrida.id,
            abonoId: item.abonoId,
            participeId: item.participeId,
          },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async marcarItemPagado(
      usuario: UsuarioAcceso | null | undefined,
      entrada: { corridaId: string; itemId: string; fechaPagada?: string | null },
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(entrada.corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (corrida.estado !== "ENVIADO_BANCO" && corrida.estado !== "PAGADA_PARCIAL") {
        throw new ErrorAbonos(
          "La corrida debe estar aprobada y enviada al banco para registrar pagos.",
          "CORRIDA_NO_APROBADA",
          400,
        );
      }

      const item = corrida.items.find((i) => i.id === entrada.itemId);
      if (!item) {
        throw new ErrorAbonos(
          "No se encontró el abono en esta corrida.",
          "ITEM_NO_ENCONTRADO",
          404,
        );
      }
      if (item.estado !== "ENVIADO_BANCO" && item.estado !== "MANUAL") {
        throw new ErrorAbonos(
          "Este abono ya fue marcado como pagado o no está listo para pago.",
          "ESTADO_ITEM_INVALIDO",
          400,
        );
      }

      const fechaPagada = entrada.fechaPagada?.trim()
        ? parsearFechaUtc(entrada.fechaPagada, "fecha de pago")
        : fechaHoyLimaUtc();

      const nuevosEstados = corrida.items.map((i) => (i.id === item.id ? "PAGADO" : i.estado));
      const nuevoEstadoCorrida = calcularEstadoCorridaTrasPago(nuevosEstados);

      return deps.repositorio.marcarItemsPagados(
        {
          corridaId: corrida.id,
          itemIds: [item.id],
          abonoIds: [item.abonoId],
          fechaPagada,
          nuevoEstadoCorrida,
          actorId: actor.id,
          ahora: obtenerAhora(),
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_ITEM_PAGADO",
          entityType: "item_corrida_pagos",
          entityId: item.id,
          metadata: {
            corridaId: corrida.id,
            abonoId: item.abonoId,
            participeId: item.participeId,
            moneda: item.moneda,
            netoAPagar: item.netoAPagar.toFixed(2),
            fechaPagada: formatearFechaIso(fechaPagada),
            estadoCorridaResultante: nuevoEstadoCorrida,
          },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async marcarItemsPagadosBloque(
      usuario: UsuarioAcceso | null | undefined,
      entrada: { corridaId: string; itemIds: readonly string[]; fechaPagada?: string | null },
      ipAddress?: string | null,
    ): Promise<CorridaPagosDetalleDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(entrada.corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (corrida.estado !== "ENVIADO_BANCO" && corrida.estado !== "PAGADA_PARCIAL") {
        throw new ErrorAbonos(
          "La corrida debe estar aprobada y enviada al banco para registrar pagos.",
          "CORRIDA_NO_APROBADA",
          400,
        );
      }

      const idsUnicos = Array.from(new Set(entrada.itemIds.filter((id) => id.trim().length > 0)));
      if (idsUnicos.length === 0) {
        throw new ErrorAbonos(
          "Selecciona al menos un abono para marcar como pagado.",
          "SELECCION_REQUERIDA",
          400,
        );
      }

      const itemsSeleccionados: ItemCorridaDTO[] = [];
      for (const id of idsUnicos) {
        const item = corrida.items.find((i) => i.id === id);
        if (!item) {
          throw new ErrorAbonos(
            "Uno de los abonos seleccionados no pertenece a esta corrida.",
            "ITEM_NO_ENCONTRADO",
            404,
          );
        }
        if (item.estado !== "ENVIADO_BANCO" && item.estado !== "MANUAL") {
          throw new ErrorAbonos(
            `El abono de ${item.participeNombre} no está pendiente de confirmación de pago.`,
            "ESTADO_ITEM_INVALIDO",
            400,
          );
        }
        itemsSeleccionados.push(item);
      }

      const fechaPagada = entrada.fechaPagada?.trim()
        ? parsearFechaUtc(entrada.fechaPagada, "fecha de pago")
        : fechaHoyLimaUtc();

      const idsSet = new Set(idsUnicos);
      const nuevosEstados = corrida.items.map((i) => (idsSet.has(i.id) ? "PAGADO" : i.estado));
      const nuevoEstadoCorrida = calcularEstadoCorridaTrasPago(nuevosEstados);
      const totalNeto = itemsSeleccionados.reduce((acc, i) => acc.add(i.netoAPagar), CERO);

      return deps.repositorio.marcarItemsPagados(
        {
          corridaId: corrida.id,
          itemIds: idsUnicos,
          abonoIds: itemsSeleccionados.map((i) => i.abonoId),
          fechaPagada,
          nuevoEstadoCorrida,
          actorId: actor.id,
          ahora: obtenerAhora(),
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_ITEMS_PAGADOS_BLOQUE",
          entityType: "corrida_pagos",
          entityId: corrida.id,
          metadata: {
            corridaId: corrida.id,
            cantidad: itemsSeleccionados.length,
            abonoIds: itemsSeleccionados.map((i) => i.abonoId),
            moneda: corrida.moneda,
            totalNeto: totalNeto.toFixed(2),
            fechaPagada: formatearFechaIso(fechaPagada),
            estadoCorridaResultante: nuevoEstadoCorrida,
          },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async descargarArchivoCorrida(
      usuario: UsuarioAcceso | null | undefined,
      corridaId: string,
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaArchivoCorrida> {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      if (!corrida.archivoClave || !corrida.archivoNombre || !corrida.archivoHashSha256) {
        throw new ErrorAbonos(
          "Esta corrida aún no tiene un archivo de pagos masivos generado.",
          "ARCHIVO_NO_DISPONIBLE",
          404,
        );
      }

      const bytes = await deps.almacenamiento.leer(corrida.archivoClave);
      const hashActual = createHash("sha256").update(bytes).digest("hex");
      if (hashActual !== corrida.archivoHashSha256) {
        throw new ErrorAbonos(
          "La integridad del archivo almacenado no coincide con el registro.",
          "INTEGRIDAD_INVALIDA",
          500,
        );
      }

      await deps.repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "CORRIDA_ARCHIVO_DESCARGADO",
        entityType: "corrida_pagos",
        entityId: corrida.id,
        metadata: {
          corridaId: corrida.id,
          fondoId: corrida.fondoId,
          archivoNombre: corrida.archivoNombre,
          archivoHashSha256: corrida.archivoHashSha256,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo: corrida.archivoNombre,
        mimeType: corrida.archivoMimeType ?? "text/csv; charset=utf-8",
        hashSha256: corrida.archivoHashSha256,
      };
    },

    async actualizarCuentaParticipe(
      usuario: UsuarioAcceso | null | undefined,
      participeId: string,
      entrada: {
        bancoAbono?: unknown;
        tipoCuentaAbono?: unknown;
        monedaCuentaAbono?: unknown;
        numeroCuentaAbono?: unknown;
      },
      ipAddress?: string | null,
    ): Promise<ParticipeCuentaDTO> {
      const actor = exigirGestorBackoffice(usuario);
      const participe = await deps.repositorio.obtenerParticipeCuentas(participeId);
      if (!participe) {
        throw new ErrorAbonos(
          "No se encontró el partícipe indicado.",
          "PARTICIPE_NO_ENCONTRADO",
          404,
        );
      }

      const fondosPermitidos = obtenerFondosPermitidos(actor);
      if (fondosPermitidos !== undefined) {
        const tieneAcceso = participe.fondosIds.some((id) => fondosPermitidos.includes(id));
        if (!tieneAcceso) {
          throw new ErrorAbonos(
            "No tienes permiso para actualizar la cuenta bancaria de este partícipe.",
            "PERMISO_DENEGADO",
            403,
          );
        }
      }

      const validada = validarCuentaAbonoParticipe(entrada);
      const cuentaEnmascarada =
        enmascararCuentaBancaria(validada.bancoAbono, validada.numeroCuentaAbono) ?? "";

      return deps.repositorio.actualizarCuentaParticipe(
        {
          participeId: participe.id,
          fondosIdsPermitidos: fondosPermitidos,
          bancoAbono: validada.bancoAbono,
          tipoCuentaAbono: validada.tipoCuentaAbono,
          monedaCuentaAbono: validada.monedaCuentaAbono,
          numeroCuentaAbono: validada.numeroCuentaAbono,
          cuentaEnmascarada,
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "PARTICIPE_CUENTA_ABONO_ACTUALIZADA",
          entityType: "participe",
          entityId: participe.id,
          metadata: {
            participeId: participe.id,
            banco: validada.bancoAbono,
            tipoCuenta: validada.tipoCuentaAbono,
            moneda: validada.monedaCuentaAbono,
            cuentaEnmascarada,
          },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async enviarCorridaPorApi(
      usuario: UsuarioAcceso | null | undefined,
      corridaId: string,
      ipAddress?: string | null,
    ) {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      const esFondoApiActivo = deps.esFondoApiActivo ?? esFondoActivoApiBancaria;
      if (!esFondoApiActivo(corrida.fondo.codigo)) {
        throw new ErrorAbonos(
          "Este fondo no tiene habilitado el envío por API bancaria. Continúa usando el archivo masivo.",
          "API_BANCARIA_NO_ACTIVA",
          400,
        );
      }

      if (corrida.estado !== "ENVIADO_BANCO" && corrida.estado !== "PAGADA_PARCIAL") {
        throw new ErrorAbonos(
          "La corrida debe estar aprobada y enviada al banco para reintentar el envío por API.",
          "ESTADO_CORRIDA_INVALIDO",
          400,
        );
      }

      if (
        !corrida.aprobadoPorId ||
        !cumpleDobleControl(corrida.preparadoPorId, corrida.aprobadoPorId)
      ) {
        throw new ErrorAbonos(
          "Por doble control, la corrida debe estar aprobada por un usuario distinto al que la preparó.",
          "DOBLE_CONTROL_REQUERIDO",
          403,
        );
      }

      const itemsBanco = corrida.items.filter((item) => item.estado === "ENVIADO_BANCO");
      if (itemsBanco.length === 0) {
        throw new ErrorAbonos(
          "No hay instrucciones pendientes de envío bancario en esta corrida.",
          "SIN_INSTRUCCIONES_BANCO",
          400,
        );
      }

      const api = deps.apiBancaria ?? obtenerApiBancaria();
      const repoApi = deps.repositorioApiBancaria ?? repositorioApiBancaria;
      const eventosPrevios = await repoApi.obtenerEventosEnvioApi(corrida.id);
      const estadoPrevio = extraerEstadoEnviosApiDeAuditoria(eventosPrevios);

      const itemsPendientes = itemsBanco.filter(
        (item) =>
          !estadoPrevio.clavesEnviadas.has(construirClaveIdempotenciaItem(corrida.id, item.id)),
      );

      if (itemsPendientes.length === 0) {
        await deps.repositorio.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CORRIDA_ENVIO_API_REINTENTO_OMITIDO",
          entityType: "corrida_pagos",
          entityId: corrida.id,
          metadata: {
            corridaId: corrida.id,
            fondoId: corrida.fondoId,
            fondoCodigo: corrida.fondo.codigo,
            proveedor: estadoPrevio.ultimoProveedor ?? api.proveedor,
            idLoteBanco: estadoPrevio.ultimoIdLoteBanco,
            cantidadOmitidas: itemsBanco.length,
            motivo: "instrucciones_ya_enviadas",
          },
          ipAddress: ipAddress ?? null,
        });
        return {
          corrida,
          enviado: false,
          omitidoPorIdempotencia: true,
          proveedor: estadoPrevio.ultimoProveedor ?? api.proveedor,
          idLoteBanco: estadoPrevio.ultimoIdLoteBanco,
          cantidadInstruccionesEnviadas: 0,
          cantidadOmitidas: itemsBanco.length,
        };
      }

      const solicitud = construirSolicitudEnvioCorridaApi(corrida, itemsPendientes);
      const envio = await api.enviarCorrida(solicitud);
      if (!envio.ok) {
        await deps.repositorio.registrarAuditoria(
          crearEventoAuditoriaEnvioApiFallido({
            actorId: actor.id,
            actorEmail: actor.email ?? null,
            corridaId: corrida.id,
            fondoId: corrida.fondoId,
            fondoCodigo: corrida.fondo.codigo,
            proveedor: envio.proveedor,
            codigoError: envio.codigoError,
            error: envio.error,
            ipAddress: ipAddress ?? null,
          }),
        );
        const statusHttp =
          envio.codigoError === "PROVEEDOR_NO_CONFIGURADO" ||
          envio.codigoError === "INTEGRACION_PENDIENTE"
            ? 503
            : 502;
        throw new ErrorAbonos(envio.error, envio.codigoError, statusHttp);
      }

      await deps.repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: envio.duplicado
          ? "CORRIDA_ENVIO_API_REINTENTO_OMITIDO"
          : "CORRIDA_ENVIADA_API_BANCARIA",
        entityType: "corrida_pagos",
        entityId: corrida.id,
        metadata: crearMetadataEnvioApi({
          corridaId: corrida.id,
          fondoId: corrida.fondoId,
          fondoCodigo: corrida.fondo.codigo,
          proveedor: envio.proveedor,
          idLoteBanco: envio.idLoteBanco,
          estadoBanco: envio.estado,
          duplicado: envio.duplicado,
          moneda: corrida.moneda,
          totalNetoBanco: solicitud.montoTotalNeto,
          solicitud,
          instrucciones: envio.instrucciones,
        }),
        ipAddress: ipAddress ?? null,
      });

      return {
        corrida,
        enviado: !envio.duplicado,
        omitidoPorIdempotencia: envio.duplicado,
        proveedor: envio.proveedor,
        idLoteBanco: envio.idLoteBanco,
        cantidadInstruccionesEnviadas: envio.duplicado ? 0 : envio.instrucciones.length,
        cantidadOmitidas: itemsBanco.length - (envio.duplicado ? 0 : envio.instrucciones.length),
      };
    },

    async consultarEstadoCorridaBanco(
      usuario: UsuarioAcceso | null | undefined,
      corridaId: string,
      idLoteBanco?: string | null,
    ) {
      const actor = exigirGestorBackoffice(usuario);
      const corrida = await deps.repositorio.obtenerCorrida(corridaId);
      if (!corrida) {
        throw new ErrorAbonos("No se encontró la corrida de pagos.", "CORRIDA_NO_ENCONTRADA", 404);
      }
      exigirGestionFondo(actor, corrida.fondoId);

      const repoApi = deps.repositorioApiBancaria ?? repositorioApiBancaria;
      let lote = idLoteBanco?.trim() ?? "";
      if (!lote) {
        const eventosPrevios = await repoApi.obtenerEventosEnvioApi(corrida.id);
        const estadoPrevio = extraerEstadoEnviosApiDeAuditoria(eventosPrevios);
        lote = estadoPrevio.ultimoIdLoteBanco ?? "";
      }

      if (!lote) {
        throw new ErrorAbonos(
          "Esta corrida aún no registra un lote enviado por API bancaria.",
          "LOTE_BANCO_NO_DISPONIBLE",
          404,
        );
      }

      const api = deps.apiBancaria ?? obtenerApiBancaria();
      return api.consultarEstado({ corridaId: corrida.id, idLoteBanco: lote });
    },
  };
}

export const servicioAbonos = crearServicioAbonos({
  repositorio: new RepositorioAbonosPrisma(),
  almacenamiento: obtenerAlmacenamientoArchivos(),
  formatoPagos: obtenerFormatoPagosMasivosPorDefecto(),
  apiBancaria: obtenerApiBancaria(),
  repositorioApiBancaria,
});
