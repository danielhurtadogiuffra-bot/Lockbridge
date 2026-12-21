import type { Metadata } from "next";
import { IngresarForm } from "./ingresar-form";

export const metadata: Metadata = {
  title: "Lockbridge · Iniciar sesión",
  description: "Acceso seguro a los portales de Lockbridge Capital",
};

interface IngresarPageProps {
  searchParams: Promise<{ destino?: string | string[] }>;
}

export default async function IngresarPage({ searchParams }: IngresarPageProps) {
  const params = await searchParams;
  const destinoInicial = Array.isArray(params.destino) ? params.destino[0] : params.destino;

  return <IngresarForm destinoInicial={destinoInicial} />;
}
