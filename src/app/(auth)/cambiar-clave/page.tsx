import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  portalPrincipalPorRol,
  puedeAccederPortal,
  requiereSegundoFactor,
  resolverPortalDeRuta,
  validarDestinoInterno,
} from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { CambiarClaveForm } from "./cambiar-clave-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Cambiar contraseña temporal",
  description: "Define una nueva contraseña personal antes de ingresar a tu portal.",
};

interface CambiarClavePageProps {
  searchParams: Promise<{
    destino?: string | string[];
  }>;
}

export default async function CambiarClavePage({ searchParams }: CambiarClavePageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/cambiar-clave");
  }

  const params = await searchParams;
  const destinoCrudo = Array.isArray(params.destino) ? params.destino[0] : params.destino;
  const fallback = portalPrincipalPorRol(usuario.rol);
  const destinoSeguro = validarDestinoInterno(destinoCrudo, fallback);
  const portalDestino = resolverPortalDeRuta(destinoSeguro.split(/[?#]/)[0] ?? "");
  const destinoFinal =
    portalDestino && !puedeAccederPortal(usuario.rol, portalDestino) ? fallback : destinoSeguro;

  if (!usuario.requiereCambioClave) {
    if (requiereSegundoFactor(usuario.rol) && !usuario.twoFactorEnabled) {
      const qs = new URLSearchParams({ configurar: "1", destino: destinoFinal });
      redirect(`/segundo-factor?${qs.toString()}`);
    }
    redirect(destinoFinal);
  }

  return (
    <CambiarClaveForm
      correo={usuario.email ?? ""}
      nombre={usuario.nombre ?? ""}
      destinoInicial={destinoFinal}
    />
  );
}
