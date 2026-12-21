import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { reemplazarDocumento } from "@/server/documentos";
import {
  leerArchivoDeFormData,
  obtenerIpSolicitud,
  responderErrorDocumento,
} from "@/server/documentos/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { id } = await context.params;
    const formData = await request.formData();

    const nombreCrudo = formData.get("nombre");
    const nombre =
      typeof nombreCrudo === "string" && nombreCrudo.trim() ? nombreCrudo.trim() : undefined;

    const visibleCampo = formData.get("visibleParaInversionistas");
    const visibleParaInversionistas =
      typeof visibleCampo === "string"
        ? visibleCampo === "true" || visibleCampo === "on"
        : undefined;

    const archivo = await leerArchivoDeFormData(formData);
    const nuevo = await reemplazarDocumento(usuario, id, {
      nombre,
      visibleParaInversionistas,
      nombreArchivo: archivo.nombreArchivo,
      mimeType: archivo.mimeType,
      contenido: archivo.contenido,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      {
        documento: {
          ...nuevo,
          createdAt: nuevo.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return responderErrorDocumento(error);
  }
}
