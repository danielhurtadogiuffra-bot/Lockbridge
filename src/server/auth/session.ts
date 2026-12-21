import { headers } from "next/headers";
import { type UsuarioAcceso, esRolInterno, esRolUsuario } from "@/lib/acceso";
import { auth } from "./config";
import { prisma } from "./prisma";

export async function obtenerUsuarioDesdeHeaders(
  requestHeaders: Headers,
): Promise<UsuarioAcceso | null> {
  const sesion = await auth.api.getSession({
    headers: requestHeaders,
  });

  if (!sesion?.user) {
    return null;
  }

  const usuarioDb = await prisma.user.findUnique({
    where: { id: sesion.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      rol: true,
      twoFactorEnabled: true,
      requiereCambioClave: true,
      asignaciones: {
        select: {
          fondoId: true,
          rol: true,
        },
      },
      accounts: {
        where: {
          providerId: "microsoft",
        },
        select: {
          id: true,
        },
        take: 1,
      },
    },
  });

  if (!usuarioDb || !esRolUsuario(usuarioDb.rol)) {
    return null;
  }

  const autenticadoConMicrosoft = usuarioDb.accounts.length > 0 && esRolInterno(usuarioDb.rol);

  return {
    id: usuarioDb.id,
    email: usuarioDb.email,
    nombre: usuarioDb.name,
    rol: usuarioDb.rol,
    twoFactorEnabled: Boolean(usuarioDb.twoFactorEnabled),
    autenticadoConMicrosoft,
    requiereCambioClave: Boolean(usuarioDb.requiereCambioClave),
    asignaciones: usuarioDb.asignaciones
      .filter((asignacion) => esRolUsuario(asignacion.rol))
      .map((asignacion) => ({
        fondoId: asignacion.fondoId,
        rol: asignacion.rol,
      })),
  };
}

export async function obtenerUsuarioActual(): Promise<UsuarioAcceso | null> {
  const requestHeaders = await headers();
  return obtenerUsuarioDesdeHeaders(requestHeaders);
}
