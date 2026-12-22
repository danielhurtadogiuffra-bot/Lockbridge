import { NextResponse } from "next/server";
import {
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
} from "../../integrations/almacenamiento";
import { ErrorAbonos } from "../../lib/abonos";
import type {
  CorridaPagosDetalleDTO,
  CorridaPagosResumenDTO,
  ResultadoDescargaArchivoCorrida,
} from "./types";

export function obtenerIpSolicitud(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorAbonos(error: unknown): NextResponse {
  if (error instanceof ErrorAbonos) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp },
    );
  }
  if (error instanceof ErrorArchivoNoEncontrado) {
    return NextResponse.json(
      { error: "El archivo de pagos solicitado no está disponible en el almacenamiento." },
      { status: 404 },
    );
  }
  if (error instanceof ErrorClaveAlmacenamientoInvalida) {
    return NextResponse.json({ error: "La ruta del archivo no es válida." }, { status: 400 });
  }
  console.error("[Abonos] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500 },
  );
}

function construirContentDispositionAdjunto(nombreArchivo: string): string {
  const seguroAscii = nombreArchivo.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "pagos.csv";
  const codificado = encodeURIComponent(nombreArchivo);
  return `attachment; filename="${seguroAscii}"; filename*=UTF-8''${codificado}`;
}

export function responderArchivoCorrida(resultado: ResultadoDescargaArchivoCorrida): NextResponse {
  const body = new Uint8Array(resultado.bytes);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": resultado.mimeType,
      "Content-Disposition": construirContentDispositionAdjunto(resultado.nombreArchivo),
      "Content-Length": String(resultado.bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "X-Document-SHA256": resultado.hashSha256,
      "Cache-Control": "private, no-store",
    },
  });
}

export function serializarCorridaResumen(corrida: CorridaPagosResumenDTO) {
  return {
    id: corrida.id,
    fondoId: corrida.fondoId,
    fondo: corrida.fondo,
    fechaPago: corrida.fechaPago.toISOString(),
    concepto: corrida.concepto,
    moneda: corrida.moneda,
    tasaRetencionIr: corrida.tasaRetencionIr.toFixed(2),
    estado: corrida.estado,
    totalBruto: corrida.totalBruto.toFixed(2),
    totalRetencionIr: corrida.totalRetencionIr.toFixed(2),
    totalNeto: corrida.totalNeto.toFixed(2),
    cantidadItems: corrida.cantidadItems,
    cantidadBanco: corrida.cantidadBanco,
    cantidadManuales: corrida.cantidadManuales,
    bancoFormato: corrida.bancoFormato,
    preparadoPorId: corrida.preparadoPorId,
    preparadoPorCorreo: corrida.preparadoPorCorreo,
    preparadoPorNombre: corrida.preparadoPorNombre,
    aprobadoPorId: corrida.aprobadoPorId,
    aprobadoPorCorreo: corrida.aprobadoPorCorreo,
    aprobadoPorNombre: corrida.aprobadoPorNombre,
    aprobadoEn: corrida.aprobadoEn ? corrida.aprobadoEn.toISOString() : null,
    archivoNombre: corrida.archivoNombre,
    archivoHashSha256: corrida.archivoHashSha256,
    archivoTamanoBytes: corrida.archivoTamanoBytes,
    createdAt: corrida.createdAt.toISOString(),
    updatedAt: corrida.updatedAt.toISOString(),
  };
}

export function serializarCorridaDetalle(corrida: CorridaPagosDetalleDTO) {
  return {
    ...serializarCorridaResumen(corrida),
    items: corrida.items.map((item) => ({
      id: item.id,
      corridaId: item.corridaId,
      abonoId: item.abonoId,
      participeId: item.participeId,
      participeNombre: item.participeNombre,
      participeDocumento: item.participeDocumento,
      tipoAbono: item.tipoAbono,
      moneda: item.moneda,
      aporte: item.aporte.toFixed(2),
      rendimientoBruto: item.rendimientoBruto.toFixed(2),
      retencionIr: item.retencionIr.toFixed(2),
      netoAPagar: item.netoAPagar.toFixed(2),
      bancoDestino: item.bancoDestino,
      tipoCuentaDestino: item.tipoCuentaDestino,
      monedaCuentaDestino: item.monedaCuentaDestino,
      cuentaDestinoEnmascarada: item.cuentaDestinoEnmascarada,
      estado: item.estado,
      motivoManual: item.motivoManual,
      marcadoManualEn: item.marcadoManualEn ? item.marcadoManualEn.toISOString() : null,
      fechaPagada: item.fechaPagada ? item.fechaPagada.toISOString() : null,
      pagadoEn: item.pagadoEn ? item.pagadoEn.toISOString() : null,
    })),
  };
}
