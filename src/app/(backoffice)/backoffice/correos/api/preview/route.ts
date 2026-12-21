import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { validarPlantillaCorreo } from "@/lib/correo";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { resolverUrlBaseCorreo, responderErrorCorreo, servicioCorreo } from "@/server/correo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:backoffice")) {
      return NextResponse.json(
        { error: "No tienes permisos para consultar vistas previas de correo." },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const plantilla = validarPlantillaCorreo(searchParams.get("plantilla"));
    const preview = servicioCorreo.obtenerVistaPreviaPlantilla(
      plantilla,
      resolverUrlBaseCorreo(request),
    );

    return NextResponse.json(preview, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorCorreo(error);
  }
}
