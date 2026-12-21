import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { CONFIG_LECTURA_EXCEL, ErrorImportacion, confirmarImportacion } from "@/server/importacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function obtenerIp(headers: Headers): string | null {
  const reenviada = headers.get("x-forwarded-for");
  if (reenviada) {
    const primera = reenviada.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  const real = headers.get("x-real-ip")?.trim();
  return real || null;
}

export async function POST(request: Request) {
  const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
  if (!usuario) {
    return NextResponse.json(
      { error: "Debes iniciar sesión para confirmar importaciones." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!puede(usuario, "portal:backoffice")) {
    return NextResponse.json(
      { error: "No tienes permisos para ejecutar la importación de cuotas." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "La solicitud debe enviarse como multipart/form-data con un archivo .xlsx." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const entrada = formData.get("archivo");
  if (!(entrada instanceof File)) {
    return NextResponse.json(
      { error: "Vuelve a adjuntar el archivo Excel (.xlsx) para confirmar la carga." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const nombreArchivo = entrada.name.trim() || "tracker.xlsx";
  if (!nombreArchivo.toLowerCase().endsWith(".xlsx")) {
    return NextResponse.json(
      { error: "Formato no soportado. Sube un archivo con extensión .xlsx." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (entrada.size === 0) {
    return NextResponse.json(
      { error: "El archivo seleccionado está vacío." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (entrada.size > CONFIG_LECTURA_EXCEL.tamanoMaximoBytes) {
    const limiteMb = Math.floor(CONFIG_LECTURA_EXCEL.tamanoMaximoBytes / (1024 * 1024));
    return NextResponse.json(
      { error: `El archivo supera el tamaño máximo permitido de ${limiteMb} MB.` },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const arrayBuffer = await entrada.arrayBuffer();
    const resultado = await confirmarImportacion({
      usuario,
      buffer: arrayBuffer,
      nombreArchivo,
      ipAddress: obtenerIp(request.headers),
    });

    return NextResponse.json(resultado, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ErrorImportacion) {
      return NextResponse.json(
        {
          error: error.message,
          codigo: error.codigo,
          vistaPrevia: error.vistaPrevia,
        },
        { status: error.statusHttp, headers: { "Cache-Control": "no-store" } },
      );
    }

    console.error("[Importacion confirmar] Error inesperado:", error);
    return NextResponse.json(
      { error: "Ocurrió un error al registrar la importación. No se guardó ningún dato." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
