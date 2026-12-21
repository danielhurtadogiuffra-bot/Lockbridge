import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ErrorUsuarioDominio } from "./validacion";

export function obtenerIpSolicitud(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function resolverBaseUrlSolicitud(request: Request): string {
  const envUrl = process.env.BETTER_AUTH_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }
  const url = new URL(request.url);
  return url.origin;
}

export function responderErrorUsuario(error: unknown): NextResponse {
  if (error instanceof ErrorUsuarioDominio) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.status },
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return NextResponse.json(
      {
        error: "Ya existe un registro vinculado con ese identificador o correo electrónico.",
        codigo: "CONFLICTO_UNICO",
      },
      { status: 409 },
    );
  }

  console.error("[Usuarios] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500 },
  );
}
