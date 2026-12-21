import { NextResponse } from "next/server";
import { sanitizarNombreArchivo } from "@/lib/onesheet";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  generarPdfOneSheet,
  obtenerDatosOneSheet,
  resolverContextoInversionista,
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
      { ok: false, error: "Debes iniciar sesión para descargar el One Sheet." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (usuario.rol !== "INVERSIONISTA") {
    return NextResponse.json(
      { ok: false, error: "Esta descarga está disponible solo para inversionistas." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { reporteId } = await context.params;
  if (!reporteId?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Identificador de reporte no válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const contexto = await resolverContextoInversionista(usuario);
  if (!contexto) {
    return NextResponse.json(
      { ok: false, error: "No tienes suscripciones vinculadas a tu usuario." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const datos = await obtenerDatosOneSheet(reporteId, {
      participeId: contexto.participeId,
      fondosSuscritosIds: contexto.fondosSuscritosIds,
    });

    const pdfBuffer = await generarPdfOneSheet(datos, {
      mostrarBloqueInversion: true,
    });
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
        error:
          error instanceof Error ? error.message : "No se pudo descargar el PDF del One Sheet.",
      },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
