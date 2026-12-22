import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioEmpresa } from "@/server/empresa";
import { EmpresaShell } from "./EmpresaShell";

export const dynamic = "force-dynamic";

export default async function EmpresaLayout({ children }: Readonly<{ children: ReactNode }>) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/empresa");
  }

  if (!puede(usuario, "portal:empresa")) {
    redirect("/acceso-denegado");
  }

  const panel = await servicioEmpresa.obtenerPanelEmpresa(usuario);
  const nombreVisible = usuario.nombre?.trim() || usuario.email || "Empresa originadora";

  return (
    <EmpresaShell
      usuarioNombre={nombreVisible}
      originadorNombre={panel.originador?.razonSocial ?? null}
    >
      {children}
    </EmpresaShell>
  );
}
