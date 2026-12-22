import type { Metadata } from "next";
import { VerificarCorreoClient } from "./verificar-correo-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Verificar correo",
  description: "Confirma tu correo electrónico para continuar con el alta de inversionista.",
};

interface VerificarCorreoPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function VerificarCorreoPage({ searchParams }: VerificarCorreoPageProps) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? (params.token[0] ?? "") : (params.token ?? "");
  return <VerificarCorreoClient token={token} />;
}
