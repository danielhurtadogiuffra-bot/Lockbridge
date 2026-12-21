import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LbAlert, LbSectionHeader } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioCorreo } from "@/server/correo";
import { PreferenciasCorreoClient } from "./preferencias-correo-client";
import "./mis-datos.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Mis datos",
  description: "Preferencias de correo del partícipe en el portal del inversionista.",
};

export default async function MisDatosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/inversionista/mis-datos");
  }
  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const datos = await servicioCorreo.obtenerPreferenciasParticipePorUsuario(usuario.id);

  return (
    <div className="lb-md-page">
      <LbSectionHeader
        eyebrow="Portal del inversionista"
        title="Mis datos"
        description="Elige qué comunicaciones deseas recibir en tu correo electrónico registrado."
      />

      {!datos ? (
        <LbAlert variant="info" title="Ficha de partícipe pendiente de vínculo">
          Tu usuario aún no está vinculado a una ficha de partícipe. Cuando nuestro equipo complete
          el vínculo, podrás configurar tus preferencias de correo desde esta pantalla.
        </LbAlert>
      ) : (
        <PreferenciasCorreoClient
          participeNombre={datos.participeNombre}
          participeCorreo={datos.participeCorreo}
          preferenciasIniciales={datos.preferencias}
        />
      )}
    </div>
  );
}
