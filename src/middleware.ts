import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import {
  esRolUsuario,
  puedeAccederPortal,
  requiereSegundoFactor,
  resolverPortalDeRuta,
} from "@/lib/acceso";

interface EstadoSesionRespuesta {
  autenticado: boolean;
  rol?: string;
  twoFactorEnabled?: boolean;
  requiereCambioClave?: boolean;
}

function redirigirAIngresar(request: NextRequest, destino: string): NextResponse {
  const url = new URL("/ingresar", request.url);
  url.searchParams.set("destino", destino);
  return NextResponse.redirect(url);
}

function redirigirACambiarClave(request: NextRequest, destino: string): NextResponse {
  const url = new URL("/cambiar-clave", request.url);
  url.searchParams.set("destino", destino);
  return NextResponse.redirect(url);
}

function esRutaSegundoFactor(pathname: string): boolean {
  return pathname === "/segundo-factor" || pathname.startsWith("/segundo-factor/");
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const destino = `${pathname}${search}`;
  const esSegundoFactor = esRutaSegundoFactor(pathname);
  const cookieSesion = getSessionCookie(request);

  if (!cookieSesion) {
    if (esSegundoFactor) {
      return NextResponse.next();
    }
    return redirigirAIngresar(request, destino);
  }

  let estado: EstadoSesionRespuesta;
  try {
    const respuesta = await fetch(new URL("/api/auth/estado", request.url), {
      headers: {
        cookie: request.headers.get("cookie") ?? "",
      },
      cache: "no-store",
    });

    if (!respuesta.ok) {
      return esSegundoFactor ? NextResponse.next() : redirigirAIngresar(request, destino);
    }

    estado = (await respuesta.json()) as EstadoSesionRespuesta;
  } catch {
    return esSegundoFactor ? NextResponse.next() : redirigirAIngresar(request, destino);
  }

  if (!estado.autenticado || !esRolUsuario(estado.rol)) {
    return esSegundoFactor ? NextResponse.next() : redirigirAIngresar(request, destino);
  }

  if (estado.requiereCambioClave) {
    return redirigirACambiarClave(request, destino);
  }

  if (esSegundoFactor) {
    return NextResponse.next();
  }

  if (requiereSegundoFactor(estado.rol) && !estado.twoFactorEnabled) {
    const url = new URL("/segundo-factor", request.url);
    url.searchParams.set("configurar", "1");
    url.searchParams.set("destino", destino);
    return NextResponse.redirect(url);
  }

  const portal = resolverPortalDeRuta(pathname);
  if (portal && !puedeAccederPortal(estado.rol, portal)) {
    return NextResponse.redirect(new URL("/acceso-denegado", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/inversionista/:path*",
    "/equipo/:path*",
    "/backoffice/:path*",
    "/segundo-factor",
    "/segundo-factor/:path*",
  ],
};
