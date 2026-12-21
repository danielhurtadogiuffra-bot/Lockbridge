import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { serializarCorridaResumen, servicioAbonos } from "@/server/abonos";
import { AbonosClient } from "./abonos-client";
import "./abonos.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Abonos programados",
  description: "Preparación, aprobación con doble control y archivo de pagos masivos a partícipes",
};

export default async function BackofficeAbonosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/abonos");
  }
  if (
    !puede(usuario, "portal:backoffice") ||
    (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
  ) {
    redirect("/acceso-denegado");
  }

  const resumen = await servicioAbonos.obtenerResumenPortal(usuario);

  return (
    <AbonosClient
      fondos={resumen.fondos}
      corridasIniciales={resumen.corridas.map(serializarCorridaResumen)}
      gruposVencimientoIniciales={resumen.gruposVencimiento}
      participesIniciales={resumen.participes.map((participe) => ({
        id: participe.id,
        nombre: participe.nombre,
        documentoEnmascarado: participe.documentoEnmascarado,
        correo: participe.correo,
        bancoAbono: participe.bancoAbono,
        tipoCuentaAbono: participe.tipoCuentaAbono,
        monedaCuentaAbono: participe.monedaCuentaAbono,
        cuentaEnmascarada: participe.cuentaEnmascarada,
        fondosIds: participe.fondosIds,
        tieneAbonosProgramados: participe.tieneAbonosProgramados,
      }))}
    />
  );
}
