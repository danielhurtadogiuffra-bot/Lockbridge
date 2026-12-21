import type { Metadata } from "next";
import { RecuperarForm } from "./recuperar-form";

export const metadata: Metadata = {
  title: "Lockbridge · Recuperar contraseña",
  description: "Solicita un enlace para restablecer tu contraseña de acceso",
};

interface RecuperarPageProps {
  searchParams: Promise<{
    token?: string | string[];
    error?: string | string[];
  }>;
}

export default async function RecuperarPage({ searchParams }: RecuperarPageProps) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const errorInicial = Array.isArray(params.error) ? params.error[0] : params.error;

  return <RecuperarForm token={token} errorInicial={errorInicial} />;
}
