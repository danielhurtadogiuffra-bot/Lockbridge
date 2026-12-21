import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { InversionistaShell } from "@/components/inversionista";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function InversionistaLayout({ children }: Readonly<{ children: ReactNode }>) {
  const usuario = await obtenerUsuarioActual();

  if (!usuario) {
    redirect("/ingresar?destino=/inversionista");
  }

  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const nombreVisible = usuario.nombre?.trim() || usuario.email || "Inversionista";

  return <InversionistaShell usuarioNombre={nombreVisible}>{children}</InversionistaShell>;
}
