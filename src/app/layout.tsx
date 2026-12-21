import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lockbridge · Inicio",
  description: "Plataforma de fondos de inversión de Lockbridge Capital",
  icons: {
    icon: "/brand/logos/lockbridge-isotipo-azul.svg",
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
