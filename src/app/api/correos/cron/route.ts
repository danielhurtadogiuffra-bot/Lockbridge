import { NextResponse } from "next/server";
import {
  ejecutarTareasProgramadasCorreos,
  proveedorCorreo,
  repositorioCorreo,
  resolverUrlBaseCorreo,
  responderErrorCorreo,
  responderNoAutorizadoCron,
  servicioCorreo,
  verificarAutorizacionCron,
} from "@/server/correo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!verificarAutorizacionCron(request)) {
    return responderNoAutorizadoCron();
  }

  try {
    const resultado = await ejecutarTareasProgramadasCorreos({
      repositorio: repositorioCorreo,
      servicio: servicioCorreo,
      proveedorTipo: proveedorCorreo.tipo,
      urlBase: resolverUrlBaseCorreo(request),
    });

    return NextResponse.json(resultado, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorCorreo(error);
  }
}
