import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BackofficeShell, type FondoNavItem } from "@/components/backoffice";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarFondosResumen } from "@/server/fondos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice",
  description: "Administración de fondos, partícipes, cuotas de participación, aportes y abonos",
};

export default async function BackofficeLayout({ children }: Readonly<{ children: ReactNode }>) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice");
  }
  if (!puede(usuario, "portal:backoffice")) {
    redirect("/acceso-denegado");
  }

  const todosFondos = await listarFondosResumen();
  const fondosVisibles: FondoNavItem[] = todosFondos
    .filter((fondo) => (usuario.rol === "ADMIN" ? true : puede(usuario, "fondo:ver", fondo.id)))
    .map((fondo) => ({
      id: fondo.id,
      codigo: fondo.codigo,
      nombre: fondo.nombre,
      moneda: fondo.moneda,
    }));

  return (
    <BackofficeShell
      usuario={{
        nombre: usuario.nombre ?? usuario.email ?? "Equipo Lockbridge",
        email: usuario.email ?? "",
        rol: usuario.rol,
      }}
      fondos={fondosVisibles}
    >
      {children}
    </BackofficeShell>
  );
}
