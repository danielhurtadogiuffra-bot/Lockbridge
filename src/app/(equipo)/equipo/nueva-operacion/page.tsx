import { redirect } from "next/navigation";
import { LbAlert, LbButton, LbSectionHeader } from "@/components/ui";
import { SIN_FONDO_ID } from "@/lib/originacion";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarContextoEquipo } from "@/server/originacion";
import { NuevaOperacionForm } from "./nueva-operacion-form";

export const dynamic = "force-dynamic";

export default async function NuevaOperacionPage({
  searchParams,
}: {
  searchParams: Promise<{ fondo?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo/nueva-operacion");
  }

  const contexto = await listarContextoEquipo(usuario);
  if (contexto.usuario.soloLectura) {
    return (
      <main className="lb-eq-content lb-eq-content--narrow">
        <LbAlert variant="warning" title="Acceso de solo lectura">
          Tu rol de Comité permite revisar operaciones, pero no registrar nuevas operaciones.
        </LbAlert>
        <div>
          <LbButton href="/equipo" variant="secondary">
            Volver a Originación
          </LbButton>
        </div>
      </main>
    );
  }

  const { fondo } = await searchParams;
  const fondoInicial =
    fondo === SIN_FONDO_ID
      ? SIN_FONDO_ID
      : contexto.fondos.some((f) => f.id === fondo)
        ? (fondo as string)
        : (contexto.fondos[0]?.id ?? SIN_FONDO_ID);

  return (
    <main className="lb-eq-content lb-eq-content--narrow">
      <LbSectionHeader
        eyebrow="Originación"
        title="Nueva operación"
        description="Registra una operación como Préstamo o Titulización, define su fondo destino (o déjala sin fondo asignado) y vincula a la empresa originadora."
        actions={
          <LbButton href={`/equipo?fondo=${encodeURIComponent(fondoInicial)}`} variant="secondary">
            Cancelar
          </LbButton>
        }
      />

      <NuevaOperacionForm
        fondoInicial={fondoInicial}
        fondos={contexto.fondos.map((f) => ({
          id: f.id,
          codigo: f.codigo,
          nombre: f.nombre,
          moneda: f.moneda,
        }))}
        originadores={contexto.originadores}
        equipoUsuarios={contexto.equipoUsuarios}
        responsableInicialId={contexto.usuario.id}
      />
    </main>
  );
}
