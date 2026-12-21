import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { esTipoDocumento, subirDocumento } from "@/server/documentos";
import {
  leerArchivoDeFormData,
  obtenerIpSolicitud,
  responderErrorDocumento,
} from "@/server/documentos/http";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioActual();
    const formData = await request.formData();

    const fondoId = String(formData.get("fondoId") ?? "").trim();
    const tipoCrudo = String(formData.get("tipo") ?? "").trim();
    const nombre = String(formData.get("nombre") ?? "");
    const codigoDocumento = String(formData.get("codigoDocumento") ?? "").trim() || undefined;
    const visibleCrudo = String(formData.get("visibleParaInversionistas") ?? "");
    const visibleParaInversionistas = visibleCrudo === "true" || visibleCrudo === "on";

    if (!esTipoDocumento(tipoCrudo)) {
      return NextResponse.json(
        { error: "Selecciona un tipo de documento válido." },
        { status: 400 },
      );
    }

    const archivo = await leerArchivoDeFormData(formData);
    const creado = await subirDocumento(usuario, {
      fondoId,
      codigoDocumento,
      tipo: tipoCrudo,
      nombre,
      nombreArchivo: archivo.nombreArchivo,
      mimeType: archivo.mimeType,
      contenido: archivo.contenido,
      visibleParaInversionistas,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      {
        documento: {
          ...creado,
          createdAt: creado.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return responderErrorDocumento(error);
  }
}
