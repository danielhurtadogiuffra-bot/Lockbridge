import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { EquipoShell } from "@/components/equipo";
import { puede, type RolUsuario } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarContextoEquipo } from "@/server/originacion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Originación y comité",
  description:
    "Gestión de originación por fondo, solicitud de información, evaluación de operaciones y bandeja de revisión",
};

export default async function EquipoLayout({ children }: Readonly<{ children: ReactNode }>) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo");
  }
  if (!puede(usuario, "portal:equipo")) {
    redirect("/acceso-denegado");
  }

  const contexto = await listarContextoEquipo(usuario);

  return (
    <EquipoShell
      usuario={{
        ...contexto.usuario,
        rol: contexto.usuario.rol as RolUsuario,
      }}
      fondos={contexto.fondos}
      cantidadSinFondo={contexto.cantidadSinFondo}
      puedeVerSinFondo={contexto.puedeVerSinFondo}
      totalBandeja={contexto.totalBandeja}
    >
      {children}
    </EquipoShell>
  );
}
