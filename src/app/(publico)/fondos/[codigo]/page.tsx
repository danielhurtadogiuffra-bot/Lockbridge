import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obtenerUsuarioActual } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Acceso al portal",
  description: "Inicia sesión para continuar en el portal del inversionista.",
};

interface FondosCodigoRedirectProps {
  params: Promise<{ codigo: string }>;
}

export default async function FondoCodigoPublicoRedirectPage({
  params,
}: FondosCodigoRedirectProps) {
  const { codigo } = await params;
  const usuario = await obtenerUsuarioActual();
  const codigoSeguro = codigo.trim();
  const destino = codigoSeguro
    ? `/inversionista/nuevas-inversiones/${encodeURIComponent(codigoSeguro)}`
    : "/inversionista/nuevas-inversiones";

  if (!usuario) {
    redirect(`/ingresar?destino=${encodeURIComponent(destino)}`);
  }

  if (usuario.rol === "INVERSIONISTA") {
    redirect(destino);
  }

  redirect("/acceso-denegado");
}
