import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { esRolUsuario, puedeAccederPortal, resolverPortalDeRuta } from "@/lib/acceso";

interface EstadoSesionRespuesta {
  autenticado: boolean;
  rol?: string;
  twoFactorEnabled?: boolean;
  requiereConfigurar2fa?: boolean;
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

/**
 * Consulta el estado de la sesión al propio servidor. Primero por la dirección
 * interna del contenedor (detrás del proxy de Railway, request.url puede
 * apuntar al dominio público o a 0.0.0.0) y, si falla, por request.url.
 */
async function consultarEstadoSesion(request: NextRequest): Promise<EstadoSesionRespuesta> {
  const puerto = process.env.PORT ?? "3000";
  const bases = [`http://127.0.0.1:${puerto}`, request.url];
  let ultimoError: unknown = null;

  for (const base of bases) {
    try {
      const respuesta = await fetch(new URL("/api/auth/estado", base), {
        headers: { cookie: request.headers.get("cookie") ?? "" },
        cache: "no-store",
        redirect: "manual",
      });
      if (respuesta.ok) {
        return (await respuesta.json()) as EstadoSesionRespuesta;
      }
      ultimoError = new Error(`HTTP ${respuesta.status} desde ${base}`);
    } catch (error) {
      ultimoError = error;
    }
  }

  throw ultimoError ?? new Error("Sin respuesta de /api/auth/estado");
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
    estado = await consultarEstadoSesion(request);
  } catch (error) {
    console.error("[middleware] No se pudo consultar /api/auth/estado:", error);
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

  if (estado.requiereConfigurar2fa) {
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
    "/empresa/:path*",
    "/segundo-factor",
    "/segundo-factor/:path*",
  ],
};
