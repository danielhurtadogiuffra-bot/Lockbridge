import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ETIQUETA_ROL, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { prisma } from "@/server/fondos/prisma";
import { CONFIG_LECTURA_EXCEL, MAPEO_COLUMNAS } from "@/server/importacion";
import { ImportarClient } from "./importar-client";
import "./importar.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Importar tracker de cuotas",
  description:
    "Carga controlada desde Excel de partícipes, suscripciones, aportes y valores cuota.",
};

export default async function ImportarTrackerPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/importar");
  }

  if (!puede(usuario, "portal:backoffice")) {
    redirect("/acceso-denegado");
  }

  const fondos = await prisma.fondo.findMany({
    select: {
      id: true,
      codigo: true,
      nombre: true,
      moneda: true,
    },
    orderBy: { codigo: "asc" },
  });

  const fondosPermitidos = fondos.filter((fondo) => puede(usuario, "fondo:administrar", fondo.id));

  const columnasGuia = MAPEO_COLUMNAS.map((columna) => ({
    campo: columna.campo,
    etiqueta: columna.etiqueta,
    requerido: columna.requerido,
    descripcion: columna.descripcion,
    ejemplo: columna.ejemplo,
    variantes: [...columna.alias],
  }));

  return (
    <div className="lb-imp-page">
      <header className="lb-imp-header">
        <div className="lb-imp-header-left">
          <Link href="/backoffice" className="lb-imp-brand">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={91}
              height={40}
              priority
              className="lb-imp-logo"
            />
          </Link>
          <span className="lb-imp-header-divider" aria-hidden="true" />
          <span className="lb-imp-header-subtitle">Backoffice · Importación de cuotas</span>
        </div>

        <nav className="lb-imp-header-nav" aria-label="Navegación de backoffice">
          <Link href="/backoffice" className="lb-imp-header-link">
            ← Volver a Backoffice
          </Link>
          <Link href="/salir" className="lb-imp-header-link">
            Cerrar sesión
          </Link>
        </nav>
      </header>

      <main className="lb-imp-main">
        <div className="lb-imp-heading">
          <span className="lb-imp-eyebrow">Backoffice · Operación de fondos</span>
          <h1 className="lb-imp-title">Importación del tracker de cuotas</h1>
          <p className="lb-imp-subtitle">
            Carga un archivo Excel (.xlsx) para registrar partícipes, suscripciones, aportes y
            valores cuota. Primero revisas la vista previa con validaciones y luego confirmas la
            operación completa en una sola transacción.
          </p>
        </div>

        <ImportarClient
          rolLabel={ETIQUETA_ROL[usuario.rol]}
          fondosPermitidos={fondosPermitidos}
          esAdmin={usuario.rol === "ADMIN"}
          columnasGuia={columnasGuia}
          tamanoMaximoMb={Math.floor(CONFIG_LECTURA_EXCEL.tamanoMaximoBytes / (1024 * 1024))}
        />
      </main>
    </div>
  );
}
