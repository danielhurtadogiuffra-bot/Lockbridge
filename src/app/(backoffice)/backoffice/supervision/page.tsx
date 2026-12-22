import { redirect } from "next/navigation";
import { SupervisionPanelClient } from "@/app/(equipo)/equipo/supervision/SupervisionPanelClient";
import { LbAlert, LbButton } from "@/components/ui";
import { ErrorSupervision } from "@/lib/supervision";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { obtenerPanelSupervision } from "@/server/supervision";

export const dynamic = "force-dynamic";

export default async function BackofficeSupervisionPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; fondo?: string; operacion?: string; tab?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/supervision");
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
      <div className="lb-bo-stack">
        <LbAlert variant="danger" title="No se pudo cargar la supervisión">
          {error instanceof ErrorSupervision
            ? error.message
            : "Ocurrió un error al consultar los proyectos en supervisión."}
        </LbAlert>
        <div>
          <LbButton href="/backoffice" variant="secondary">
            Volver a Backoffice
          </LbButton>
        </div>
      </div>
    );
  }

  return (
    <div className="lb-bo-stack">
      <SupervisionPanelClient
        key={`${panel.vista}-${panel.fondoActivoId ?? "sin-fondo"}-${panel.proyectoActivo?.proyecto.id ?? "sin-op"}-${tab ?? "seg"}`}
        panelInicial={panel}
        rutaBase="/backoffice/supervision"
        apiBasePath="/backoffice/supervision/api"
        tabInicial={tab ?? null}
      />
    </div>
  );
}
