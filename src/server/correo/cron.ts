import crypto from "node:crypto";
import {
  formatearFechaCortaCorreo,
  formatearMesLargoCorreo,
  formatearMonedaCorreo,
} from "../../lib/correo";
import type { ServicioCorreo } from "./servicio";
import type { RepositorioCorreo, ResultadoCronCorreos, ResumenTareaCron } from "./types";

const DIAS_MS = 24 * 60 * 60 * 1000;

const ETIQUETA_TIPO_ABONO: Record<"INTERES" | "CAPITAL" | "DIVIDENDO", string> = {
  INTERES: "Interés",
  CAPITAL: "Devolución de capital",
  DIVIDENDO: "Dividendo",
};

function resumenVacio(nota?: string): ResumenTareaCron {
  return {
    evaluados: 0,
    enviados: 0,
    omitidos: 0,
    fallidos: 0,
    ...(nota ? { nota } : {}),
  };
}

function acumularResultado(
  resumen: ResumenTareaCron,
  estado: "ENVIADO" | "FALLIDO" | "OMITIDO" | "DUPLICADO",
): void {
  resumen.evaluados += 1;
  if (estado === "ENVIADO") {
    resumen.enviados += 1;
  } else if (estado === "FALLIDO") {
    resumen.fallidos += 1;
  } else {
    resumen.omitidos += 1;
  }
}

function obtenerFechaLimaPartes(fecha: Date): { anio: number; mes: number; dia: number } {
  const formateador = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const texto = formateador.format(fecha);
  const [anioStr, mesStr, diaStr] = texto.split("-");
  return {
    anio: Number(anioStr),
    mes: Number(mesStr),
    dia: Number(diaStr),
  };
}

function calcularMesAnteriorIso(fecha: Date): string {
  const { anio, mes } = obtenerFechaLimaPartes(fecha);
  if (mes === 1) {
    return `${anio - 1}-12`;
  }
  return `${anio}-${String(mes - 1).padStart(2, "0")}`;
}

function calcularAnioMesActual(fecha: Date): string {
  const { anio, mes } = obtenerFechaLimaPartes(fecha);
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

function esHechoRelevante(codigoDocumento: string, nombre: string): boolean {
  const codigoNorm = codigoDocumento.trim().toUpperCase();
  const nombreNorm = nombre.trim().toLowerCase();
  return codigoNorm.startsWith("HR") || nombreNorm.includes("hecho relevante");
}

/**
 * Compara el encabezado `Authorization: Bearer <token>` contra `CRON_SECRET`
 * usando `crypto.timingSafeEqual` sobre resúmenes SHA-256 para evitar fugas por longitud o tiempo.
 * Nunca registra el secreto ni el encabezado recibido.
 */
export function verificarAutorizacionCron(
  request: Request,
  cronSecret: string | undefined = process.env.CRON_SECRET,
): boolean {
  const secretoConfigurado = cronSecret?.trim();
  if (!secretoConfigurado) {
    return false;
  }

  const encabezado = request.headers.get("authorization");
  if (!encabezado) {
    return false;
  }

  const coincidencia = /^Bearer\s+(.+)$/i.exec(encabezado.trim());
  const tokenRecibido = coincidencia?.[1]?.trim();
  if (!tokenRecibido) {
    return false;
  }

  const hashEsperado = crypto.createHash("sha256").update(secretoConfigurado, "utf8").digest();
  const hashRecibido = crypto.createHash("sha256").update(tokenRecibido, "utf8").digest();
  return crypto.timingSafeEqual(hashEsperado, hashRecibido);
}

export async function ejecutarTareasProgramadasCorreos(deps: {
  repositorio: RepositorioCorreo;
  servicio: ServicioCorreo;
  proveedorTipo: "SIMULADO" | "RESEND";
  ahora?: () => Date;
  urlBase?: string;
}): Promise<ResultadoCronCorreos> {
  const ahora = (deps.ahora ?? (() => new Date()))();
  const partesLima = obtenerFechaLimaPartes(ahora);
  const mesAnteriorIso = calcularMesAnteriorIso(ahora);
  const anioMesActual = calcularAnioMesActual(ahora);

  const tareas: Record<string, ResumenTareaCron> = {
    ONE_SHEET_MENSUAL: resumenVacio(),
    AVISO_PROXIMO_ABONO: resumenVacio(),
    CONFIRMACION_ABONO: resumenVacio(),
    INVITACION_ENTRAR: resumenVacio(),
    HECHO_RELEVANTE: resumenVacio(),
    SESION_SEGUIMIENTO: resumenVacio(),
    ACTUALIZAR_DATOS: resumenVacio(
      "Pendiente de incorporar fecha de vencimiento de ficha PLAFT (Fase 3).",
    ),
  };

  // 1. One Sheet mensual (a partir del día 5 en hora de Lima, idempotente por reporte + partícipe).
  if (partesLima.dia >= 5) {
    const candidatos = await deps.repositorio.listarCandidatosOneSheet(mesAnteriorIso);
    for (const item of candidatos) {
      const res = await deps.servicio.enviarCorreoPlantilla({
        plantilla: "ONE_SHEET_MENSUAL",
        destinatario: item.participeCorreo,
        datos: {
          nombre: item.participeNombre,
          fondoNombre: item.fondoNombre,
          mesLabel: formatearMesLargoCorreo(item.mes),
          resumenMes:
            "El One Sheet del periodo ya se encuentra publicado y disponible para consulta en tu portal.",
          rutaPortal: `/inversionista/one-sheet?fondoId=${encodeURIComponent(item.fondoId)}&mes=${encodeURIComponent(item.mes)}`,
        },
        urlBase: deps.urlBase,
        claveIdempotencia: `ONE_SHEET_MENSUAL:${item.reporteId}:${item.participeId}`,
        participeId: item.participeId,
        usuarioId: item.usuarioId,
        fondoId: item.fondoId,
      });
      acumularResultado(tareas.ONE_SHEET_MENSUAL!, res.estado);
    }
  } else {
    tareas.ONE_SHEET_MENSUAL!.nota = "Aún no corresponde el disparo mensual (día 5 de cada mes).";
  }

  // 2. Aviso de próximo abono (hasta 3 días antes de la fecha programada).
  const inicioHoyUtc = new Date(
    Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate(), 0, 0, 0, 0),
  );
  const limiteProximoAbono = new Date(inicioHoyUtc.getTime() + 4 * DIAS_MS - 1);
  const proximosAbonos = await deps.repositorio.listarCandidatosProximoAbono(
    inicioHoyUtc,
    limiteProximoAbono,
  );
  for (const abono of proximosAbonos) {
    const res = await deps.servicio.enviarCorreoPlantilla({
      plantilla: "AVISO_PROXIMO_ABONO",
      destinatario: abono.participeCorreo,
      datos: {
        nombre: abono.participeNombre,
        fondoNombre: abono.fondoNombre,
        fechaProgramada: formatearFechaCortaCorreo(abono.fechaProgramada),
        tipoAbonoLabel: ETIQUETA_TIPO_ABONO[abono.tipo],
        montoTexto: formatearMonedaCorreo(abono.montoTexto, abono.moneda),
        rutaPortal: "/inversionista",
      },
      urlBase: deps.urlBase,
      claveIdempotencia: `AVISO_PROXIMO_ABONO:${abono.abonoId}:${abono.participeId}`,
      participeId: abono.participeId,
      usuarioId: abono.usuarioId,
      fondoId: abono.fondoId,
    });
    acumularResultado(tareas.AVISO_PROXIMO_ABONO!, res.estado);
  }

  // 3. Confirmación de abono (abonos pagados en los últimos 7 días).
  const hace7Dias = new Date(ahora.getTime() - 7 * DIAS_MS);
  const abonosPagados = await deps.repositorio.listarCandidatosConfirmacionAbono(hace7Dias);
  for (const abono of abonosPagados) {
    const fecha = abono.fechaPagada ?? abono.fechaProgramada;
    const res = await deps.servicio.enviarCorreoPlantilla({
      plantilla: "CONFIRMACION_ABONO",
      destinatario: abono.participeCorreo,
      datos: {
        nombre: abono.participeNombre,
        fondoNombre: abono.fondoNombre,
        fechaPagada: formatearFechaCortaCorreo(fecha),
        tipoAbonoLabel: ETIQUETA_TIPO_ABONO[abono.tipo],
        montoTexto: formatearMonedaCorreo(abono.montoTexto, abono.moneda),
        rutaPortal: "/inversionista",
      },
      urlBase: deps.urlBase,
      claveIdempotencia: `CONFIRMACION_ABONO:${abono.abonoId}:${abono.participeId}`,
      participeId: abono.participeId,
      usuarioId: abono.usuarioId,
      fondoId: abono.fondoId,
    });
    acumularResultado(tareas.CONFIRMACION_ABONO!, res.estado);
  }

  // 4. Invitación a entrar (60 días sin actividad registrada en sesiones).
  const hace60Dias = new Date(ahora.getTime() - 60 * DIAS_MS);
  const inactivos = await deps.repositorio.listarCandidatosInactividad(hace60Dias);
  for (const candidato of inactivos) {
    const diasSinIngresar = Math.max(
      60,
      Math.floor((ahora.getTime() - candidato.ultimaActividadEn.getTime()) / DIAS_MS),
    );
    const res = await deps.servicio.enviarCorreoPlantilla({
      plantilla: "INVITACION_ENTRAR",
      destinatario: candidato.participeCorreo,
      datos: {
        nombre: candidato.participeNombre,
        diasSinIngresar,
        rutaPortal: "/inversionista",
      },
      urlBase: deps.urlBase,
      claveIdempotencia: `INVITACION_ENTRAR:${candidato.participeId}:${anioMesActual}`,
      participeId: candidato.participeId,
      usuarioId: candidato.usuarioId,
    });
    acumularResultado(tareas.INVITACION_ENTRAR!, res.estado);
  }

  // 5 y 6. Documentos visibles publicados recientemente (hecho relevante / sesión de seguimiento).
  const hace10Dias = new Date(ahora.getTime() - 10 * DIAS_MS);
  const documentos = await deps.repositorio.listarCandidatosDocumentos(hace10Dias);
  for (const doc of documentos) {
    if (doc.tipo === "SESION_SEGUIMIENTO") {
      const res = await deps.servicio.enviarCorreoPlantilla({
        plantilla: "SESION_SEGUIMIENTO",
        destinatario: doc.participeCorreo,
        datos: {
          nombre: doc.participeNombre,
          fondoNombre: doc.fondoNombre,
          fechaHoraTexto: formatearFechaCortaCorreo(doc.createdAt),
          modalidad: "Virtual",
          agendaResumen: doc.nombre,
          rutaPortal: "/inversionista/documentos",
        },
        urlBase: deps.urlBase,
        claveIdempotencia: `SESION_SEGUIMIENTO:${doc.documentoId}:${doc.participeId}`,
        participeId: doc.participeId,
        usuarioId: doc.usuarioId,
        fondoId: doc.fondoId,
      });
      acumularResultado(tareas.SESION_SEGUIMIENTO!, res.estado);
      continue;
    }

    if (
      doc.createdAt.getTime() >= hace7Dias.getTime() &&
      esHechoRelevante(doc.codigoDocumento, doc.nombre)
    ) {
      const res = await deps.servicio.enviarCorreoPlantilla({
        plantilla: "HECHO_RELEVANTE",
        destinatario: doc.participeCorreo,
        datos: {
          nombre: doc.participeNombre,
          fondoNombre: doc.fondoNombre,
          tituloHecho: doc.nombre,
          resumen:
            "Se publicó un documento de hecho relevante para tu fondo. Revísalo en la sección de Documentos del portal.",
          fechaPublicacion: formatearFechaCortaCorreo(doc.createdAt),
          rutaPortal: "/inversionista/documentos",
        },
        urlBase: deps.urlBase,
        claveIdempotencia: `HECHO_RELEVANTE:${doc.documentoId}:${doc.participeId}`,
        participeId: doc.participeId,
        usuarioId: doc.usuarioId,
        fondoId: doc.fondoId,
      });
      acumularResultado(tareas.HECHO_RELEVANTE!, res.estado);
    }
  }

  await deps.repositorio.registrarAuditoria({
    actorId: null,
    actorEmail: "cron@sistema",
    action: "CORREO_CRON_EJECUTADO",
    entityType: "correo_cron",
    entityId: null,
    metadata: {
      ejecutadoEn: ahora.toISOString(),
      proveedor: deps.proveedorTipo,
      tareas,
    },
    ipAddress: null,
  });

  return {
    ejecutadoEn: ahora.toISOString(),
    proveedor: deps.proveedorTipo,
    tareas,
  };
}
