import { redirect } from "next/navigation";
import { LbAlert, LbButton } from "@/components/ui";
import { ErrorFormalizacion } from "@/lib/formalizacion";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarPanelFormalizacion } from "@/server/formalizacion";
import { FormalizacionPanelClient } from "./formalizacion-panel-client";

export const dynamic = "force-dynamic";

export default async function FormalizacionPage({
  searchParams,
}: {
  searchParams: Promise<{ fondo?: string; operacion?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo/formalizacion");
  }

  const { fondo, operacion } = await searchParams;

  let panel;
  try {
    panel = await listarPanelFormalizacion(usuario, fondo ?? null, operacion ?? null);
  } catch (error) {
    if (error instanceof ErrorFormalizacion && error.statusHttp === 403) {
      redirect("/acceso-denegado");
    }
    return (
      <main className="lb-eq-content">
        <LbAlert variant="danger" title="No se pudo cargar la formalización">
          {error instanceof ErrorFormalizacion
            ? error.message
            : "Ocurrió un error al consultar los expedientes de formalización."}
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
      <FormalizacionPanelClient
        key={`${panel.fondoActivoId ?? "sin-fondo"}-${panel.operacionActivaId ?? "sin-operacion"}`}
        panelInicial={panel}
      />
    </main>
  );
}
