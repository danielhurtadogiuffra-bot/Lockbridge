import type { Metadata } from "next";
import { servicioUsuarios } from "@/server/usuarios";
import { ActivarForm } from "./activar-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Activar cuenta",
  description: "Define tu contraseña y completa la activación de tu cuenta en Lockbridge Capital.",
};

interface ActivarPageProps {
  searchParams: Promise<{
    token?: string | string[];
  }>;
}

export default async function ActivarPage({ searchParams }: ActivarPageProps) {
  const params = await searchParams;
  const token = (Array.isArray(params.token) ? params.token[0] : params.token) ?? "";
  const consulta = await servicioUsuarios.consultarInvitacionPorToken(token);

  return <ActivarForm token={token} consulta={consulta} />;
}
