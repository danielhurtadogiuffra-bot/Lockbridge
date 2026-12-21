import { NextResponse } from "next/server";
import { debeConfigurarSegundoFactor, portalPrincipalPorRol } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const usuario = await obtenerUsuarioDesdeHeaders(request.headers);

  if (!usuario) {
    return NextResponse.json(
      { autenticado: false },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  return NextResponse.json(
    {
      autenticado: true,
      rol: usuario.rol,
      twoFactorEnabled: usuario.twoFactorEnabled,
      autenticadoConMicrosoft: Boolean(usuario.autenticadoConMicrosoft),
      requiereConfigurar2fa: debeConfigurarSegundoFactor(usuario),
      requiereCambioClave: Boolean(usuario.requiereCambioClave),
      email: usuario.email ?? "",
      destinoPrincipal: portalPrincipalPorRol(usuario.rol),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
