import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  debeConfigurarSegundoFactor,
  portalPrincipalPorRol,
  puedeAccederPortal,
  resolverPortalDeRuta,
  validarDestinoInterno,
} from "@/lib/acceso";
import { microsoftEstaConfigurado, obtenerMensajeErrorMicrosoft } from "@/server/auth/microsoft";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { IngresarForm } from "./ingresar-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Iniciar sesión",
  description: "Acceso seguro a los portales de Lockbridge Capital",
};

interface IngresarPageProps {
  searchParams: Promise<{
    destino?: string | string[];
    error?: string | string[];
    microsoft?: string | string[];
  }>;
}

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function IngresarPage({ searchParams }: IngresarPageProps) {
  const params = await searchParams;
  const destinoInicial = primerValor(params.destino);
  const errorParam = primerValor(params.error);
  const microsoftParam = primerValor(params.microsoft);

  if (microsoftParam === "1" && !errorParam) {
    const usuario = await obtenerUsuarioActual();
    if (usuario) {
      const fallback = portalPrincipalPorRol(usuario.rol);
      const rutaSegura = validarDestinoInterno(destinoInicial, fallback);
      const portalDestino = resolverPortalDeRuta(rutaSegura.split(/[?#]/)[0] ?? "");
      const destinoFinal =
        portalDestino && !puedeAccederPortal(usuario.rol, portalDestino) ? fallback : rutaSegura;

      if (usuario.requiereCambioClave) {
        const qs = new URLSearchParams({ destino: destinoFinal });
        redirect(`/cambiar-clave?${qs.toString()}`);
      }

      if (debeConfigurarSegundoFactor(usuario)) {
        const qs = new URLSearchParams({ configurar: "1", destino: destinoFinal });
        redirect(`/segundo-factor?${qs.toString()}`);
      }

      redirect(destinoFinal);
    }
  }

  return (
    <IngresarForm
      destinoInicial={destinoInicial}
      microsoftHabilitado={microsoftEstaConfigurado()}
      errorInicial={obtenerMensajeErrorMicrosoft(errorParam)}
    />
  );
}
