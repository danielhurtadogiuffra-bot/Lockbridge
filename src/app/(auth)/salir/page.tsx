import type { Metadata } from "next";
import { SalirAccion } from "./salir-accion";

export const metadata: Metadata = {
  title: "Lockbridge · Cerrar sesión",
  description: "Cierra tu sesión activa en la plataforma Lockbridge Capital",
};

export default function SalirPage() {
  return <SalirAccion />;
}
