import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LbAlert, LbSectionHeader } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioCorreo } from "@/server/correo";
import { servicioRegistro } from "@/server/registro";
import { MisDatosRegistroClient } from "./mis-datos-registro-client";
import { PreferenciasCorreoClient } from "./preferencias-correo-client";
import "./mis-datos.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Mis datos",
  description:
    "Ficha de registro de cliente, perfil de inversionista, cuenta de pagos y preferencias de correo.",
};

export default async function MisDatosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/inversionista/mis-datos");
  }
  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const [misDatos, datosPreferencias] = await Promise.all([
    servicioRegistro.obtenerMisDatos(usuario.id),
    servicioCorreo.obtenerPreferenciasParticipePorUsuario(usuario.id),
  ]);

  return (
    <div className="lb-md-page">
      <LbSectionHeader
        eyebrow="Portal del inversionista"
        title="Mis datos"
        description="Completa tu ficha de registro de cliente, tu perfil de inversionista, tu cuenta bancaria para abonos y tus preferencias de correo."
      />

      <MisDatosRegistroClient datosIniciales={misDatos} />

      <section id="seccion-preferencias" className="lb-md-prefs-section">
        {!datosPreferencias ? (
          <LbAlert variant="info" title="Preferencias de correo disponibles al aprobar tu alta">
            Tu ficha de partícipe se creará y vinculará a tu cuenta cuando cumplimiento apruebe tu
            expediente. En ese momento podrás configurar tus preferencias de correo desde esta
            sección.
          </LbAlert>
        ) : (
          <PreferenciasCorreoClient
            participeNombre={datosPreferencias.participeNombre}
            participeCorreo={datosPreferencias.participeCorreo}
            preferenciasIniciales={datosPreferencias.preferencias}
          />
        )}
      </section>
    </div>
  );
}
