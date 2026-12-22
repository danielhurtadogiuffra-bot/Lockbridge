import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obtenerUsuarioActual } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Acceso al portal",
  description: "Inicia sesión para continuar en el portal del inversionista.",
};

export default async function FondosPublicoRedirectPage() {
  const usuario = await obtenerUsuarioActual();
  const destino = "/inversionista/nuevas-inversiones";

  if (!usuario) {
    redirect(`/ingresar?destino=${encodeURIComponent(destino)}`);
  }

  if (usuario.rol === "INVERSIONISTA") {
    redirect(destino);
  }

  redirect("/acceso-denegado");
}
