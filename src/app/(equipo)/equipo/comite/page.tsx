import { redirect } from "next/navigation";
import { LbAlert, LbButton } from "@/components/ui";
import { ErrorComite } from "@/lib/comite";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarPanelSesionesComite } from "@/server/comite";
import { ComiteSesionesClient } from "./comite-sesiones-client";

export const dynamic = "force-dynamic";

export default async function ComiteSesionesPage({
  searchParams,
}: {
  searchParams: Promise<{ fondo?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo/comite");
  }

  const { fondo } = await searchParams;

  let panel;
  try {
    panel = await listarPanelSesionesComite(usuario, fondo ?? null);
  } catch (error) {
    if (error instanceof ErrorComite && error.statusHttp === 403) {
      redirect("/acceso-denegado");
    }
    return (
      <main className="lb-eq-content">
        <LbAlert variant="danger" title="No se pudieron cargar las sesiones de comité">
          {error instanceof ErrorComite
            ? error.message
            : "Ocurrió un error al consultar las sesiones del comité."}
        </LbAlert>
        <div>
          <LbButton href="/equipo" variant="secondary">
            Volver a Originación
          </LbButton>
        </div>
      </main>
    );
  }

  return (
    <main className="lb-eq-content">
      <ComiteSesionesClient panelInicial={panel} />
    </main>
  );
}
