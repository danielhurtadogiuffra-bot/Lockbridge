import { notFound, redirect } from "next/navigation";
import { OperacionesFondoRail } from "@/components/equipo";
import { LbAlert, LbButton } from "@/components/ui";
import { ErrorOriginacion } from "@/lib/originacion";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarContextoEquipo, obtenerFichaOperacion } from "@/server/originacion";
import { OperacionFichaClient } from "./operacion-ficha-client";

export const dynamic = "force-dynamic";

const PESTANAS_VALIDAS = new Set([
  "resumen",
  "informacion",
  "evaluacion",
  "comite",
  "formalizacion",
  "bitacora",
]);

export default async function OperacionFichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ operacionId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo");
  }

  const { operacionId } = await params;
  const { tab } = await searchParams;
  const tabInicial = tab && PESTANAS_VALIDAS.has(tab) ? tab : "resumen";

  let ficha;
  let contexto;
  try {
    [ficha, contexto] = await Promise.all([
      obtenerFichaOperacion(usuario, operacionId),
      listarContextoEquipo(usuario),
    ]);
  } catch (error) {
    if (error instanceof ErrorOriginacion && error.statusHttp === 404) {
      notFound();
    }
    if (error instanceof ErrorOriginacion && error.statusHttp === 403) {
      redirect("/acceso-denegado");
    }
    return (
      <main className="lb-eq-content">
        <LbAlert variant="danger" title="No se pudo cargar la operación">
          {error instanceof ErrorOriginacion
            ? error.message
            : "Ocurrió un error al consultar la ficha de la operación."}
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
    <div className="lb-eq-workspace">
      <OperacionesFondoRail
        fondoParam={ficha.navegacionFondo.fondoParam}
        fondoNombre={ficha.operacion.fondoNombre}
        operaciones={ficha.navegacionFondo.operaciones}
        operacionActivaId={ficha.operacion.id}
        puedeEditar={ficha.puedeEditar}
      />

      <main className="lb-eq-content">
        <OperacionFichaClient
          fichaInicial={ficha}
          tabInicial={tabInicial}
          fondosDisponibles={contexto.fondos.map((f) => ({
            id: f.id,
            codigo: f.codigo,
            nombre: f.nombre,
            moneda: f.moneda,
          }))}
          originadoresDisponibles={contexto.originadores}
          equipoUsuarios={contexto.equipoUsuarios}
        />
      </main>
    </div>
  );
}
