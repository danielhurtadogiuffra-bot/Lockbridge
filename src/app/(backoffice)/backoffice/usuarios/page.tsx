import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioUsuarios } from "@/server/usuarios";
import { UsuariosClient } from "./usuarios-client";
import "./usuarios.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Usuarios y accesos",
  description: "Gestión de usuarios, invitaciones con enlace de 72 horas y vínculo con partícipes.",
};

export default async function UsuariosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/usuarios");
  }
  if (!puede(usuario, "portal:backoffice") || usuario.rol !== "ADMIN") {
    redirect("/acceso-denegado");
  }

  const panel = await servicioUsuarios.listarPanelUsuarios(usuario);

  return <UsuariosClient datosIniciales={panel} />;
}
