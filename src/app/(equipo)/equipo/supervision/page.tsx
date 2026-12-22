import { redirect } from "next/navigation";
import { LbAlert, LbButton } from "@/components/ui";
import { ErrorSupervision } from "@/lib/supervision";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { obtenerPanelSupervision } from "@/server/supervision";
import { SupervisionPanelClient } from "./SupervisionPanelClient";

export const dynamic = "force-dynamic";

export default async function EquipoSupervisionPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; fondo?: string; operacion?: string; tab?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo/supervision");
  }

  const { vista, fondo, operacion, tab } = await searchParams;

  let panel;
  try {
    panel = await obtenerPanelSupervision(usuario, {
      vista: vista ?? null,
      fondoId: fondo ?? null,
      operacionId: operacion ?? null,
    });
  } catch (error) {
    if (error instanceof ErrorSupervision && error.statusHttp === 403) {
      redirect("/acceso-denegado");
    }
    return (
      <main className="lb-eq-content">
        <LbAlert variant="danger" title="No se pudo cargar la supervisión">
          {error instanceof ErrorSupervision
            ? error.message
            : "Ocurrió un error al consultar los proyectos en supervisión."}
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
      <SupervisionPanelClient
        key={`${panel.vista}-${panel.fondoActivoId ?? "sin-fondo"}-${panel.proyectoActivo?.proyecto.id ?? "sin-op"}-${tab ?? "seg"}`}
        panelInicial={panel}
        rutaBase="/equipo/supervision"
        apiBasePath="/equipo/supervision/api"
        tabInicial={tab ?? null}
      />
    </main>
  );
}
