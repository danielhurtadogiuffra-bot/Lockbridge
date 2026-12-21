import { NextResponse } from "next/server";
import { sanitizarNombreArchivo, usuarioPuedeEditarOneSheet } from "@/lib/onesheet";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  generarPdfOneSheet,
  obtenerDatosOneSheet,
  statusHttpErrorOneSheet,
} from "@/server/onesheet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ reporteId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
  if (!usuario) {
    return NextResponse.json(
      { ok: false, error: "Debes iniciar sesión para descargar el PDF." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { reporteId } = await context.params;
  if (!reporteId?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Identificador de reporte no válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const datos = await obtenerDatosOneSheet(reporteId);
    if (!usuarioPuedeEditarOneSheet(usuario, datos.fondo.id)) {
      return NextResponse.json(
        { ok: false, error: "No tienes permiso para descargar este One Sheet." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const pdfBuffer = await generarPdfOneSheet(datos);
    const nombreArchivo = `one-sheet-${sanitizarNombreArchivo(datos.fondo.codigo)}-${sanitizarNombreArchivo(datos.mes)}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const status = statusHttpErrorOneSheet(error);
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "No se pudo generar el PDF del One Sheet.",
      },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
