import type { Metadata } from "next";
import { SegundoFactorForm } from "./segundo-factor-form";

export const metadata: Metadata = {
  title: "Lockbridge · Verificación en dos pasos",
  description: "Confirma tu identidad con un código de verificación temporal",
};

interface SegundoFactorPageProps {
  searchParams: Promise<{
    configurar?: string | string[];
    destino?: string | string[];
  }>;
}

export default async function SegundoFactorPage({ searchParams }: SegundoFactorPageProps) {
  const params = await searchParams;
  const configurarParam = Array.isArray(params.configurar)
    ? params.configurar[0]
    : params.configurar;
  const destinoInicial = Array.isArray(params.destino) ? params.destino[0] : params.destino;

  return (
    <SegundoFactorForm
      configurarInicial={configurarParam === "1"}
      destinoInicial={destinoInicial}
    />
  );
}
