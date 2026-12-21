import "@/components/onesheet/onesheet.css";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { puedeAccederPortal, requiereSegundoFactor } from "@/lib/acceso";
import {
  crearIndicadoresPorDefecto,
  serializarIndicadoresAutomaticos,
  validarIndicadoresOneSheet,
  validarMesOneSheet,
  type IndicadoresOneSheetEditables,
} from "@/lib/onesheet";
import { obtenerUsuarioActual } from "@/server/auth/session";
import {
  calcularAutomaticosParaEditor,
  listarFondosBackofficeParaOneSheet,
  listarReportesBackoffice,
} from "@/server/onesheet";
import { OneSheetEditorClient } from "./editor-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice · One Sheet mensual",
  description: "Edición de borradores, publicación y descarga PDF del One Sheet mensual",
};

interface BackofficeOneSheetPageProps {
  searchParams: Promise<{
    fondoId?: string | string[];
    mes?: string | string[];
  }>;
}

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function BackofficeOneSheetPage({
  searchParams,
}: BackofficeOneSheetPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/one-sheet");
  }
  if (requiereSegundoFactor(usuario.rol) && !usuario.twoFactorEnabled) {
    redirect("/segundo-factor?configurar=1&destino=/backoffice/one-sheet");
  }
  if (!puedeAccederPortal(usuario.rol, "backoffice")) {
    redirect("/acceso-denegado");
  }

  const fondos = await listarFondosBackofficeParaOneSheet(usuario);
  if (fondos.length === 0) {
    return (
      <div className="lb-os-page">
        <header className="lb-os-topbar">
          <div className="lb-os-topbar-left">
            <Link href="/" className="lb-os-brand-link">
              <Image
                src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
                alt="Lockbridge Capital"
                width={154}
                height={34}
                priority
                className="lb-os-brand-logo"
              />
            </Link>
            <span className="lb-os-topbar-title">Backoffice · One Sheet mensual</span>
          </div>
          <Link href="/backoffice" className="lb-os-topbar-link">
            Volver a Backoffice
          </Link>
        </header>
        <main className="lb-os-container">
          <section className="lb-os-empty">
            <h1 className="lb-os-empty-title">No tienes fondos asignados</h1>
            <p className="lb-os-empty-text">
              Para crear o publicar un One Sheet mensual necesitas tener al menos un fondo asignado
              a tu cuenta de backoffice o administración.
            </p>
          </section>
        </main>
      </div>
    );
  }

  const params = await searchParams;
  const fondoIdParam = primerValor(params.fondoId);
  const mesParam = primerValor(params.mes);

  const fondoSeleccionado = fondos.find((f) => f.id === fondoIdParam) ?? fondos[0]!;

  let mesSeleccionado = "2026-11";
  if (mesParam) {
    try {
      mesSeleccionado = validarMesOneSheet(mesParam);
    } catch {
      mesSeleccionado = "2026-11";
    }
  }

  const [reportes, calculo] = await Promise.all([
    listarReportesBackoffice(usuario),
    calcularAutomaticosParaEditor(usuario, fondoSeleccionado.id, mesSeleccionado),
  ]);

  const reporteExistente =
    reportes.find((r) => r.fondoId === fondoSeleccionado.id && r.mes === mesSeleccionado) ?? null;

  const editablesPorDefecto = crearIndicadoresPorDefecto(fondoSeleccionado.moneda);
  const resumenPorDefecto = `Durante el periodo evaluado, ${fondoSeleccionado.nombre} mantuvo seguimiento mensual de sus operaciones vigentes y del cumplimiento de sus cronogramas de abonos. Los resultados financieros mostrados se calculan a partir de la valorización y movimientos registrados en la plataforma.`;

  let reporteInicial: {
    id: string;
    estado: "BORRADOR" | "PUBLICADO";
    resumenEjecutivo: string;
    editables: IndicadoresOneSheetEditables;
    publicadoEn: string | null;
    publicadoPorCorreo: string | null;
  } | null = null;

  if (reporteExistente) {
    let editablesValidados: IndicadoresOneSheetEditables;
    try {
      editablesValidados = validarIndicadoresOneSheet(reporteExistente.indicadoresJson);
    } catch {
      editablesValidados = editablesPorDefecto;
    }

    reporteInicial = {
      id: reporteExistente.id,
      estado: reporteExistente.estado,
      resumenEjecutivo: reporteExistente.resumenEjecutivo,
      editables: editablesValidados,
      publicadoEn: reporteExistente.publicadoEn ? reporteExistente.publicadoEn.toISOString() : null,
      publicadoPorCorreo: reporteExistente.publicadoPorCorreo,
    };
  }

  return (
    <OneSheetEditorClient
      key={`${fondoSeleccionado.id}-${mesSeleccionado}-${reporteInicial?.id ?? "nuevo"}`}
      fondos={fondos.map((f) => ({
        id: f.id,
        codigo: f.codigo,
        nombre: f.nombre,
        moneda: f.moneda,
        tipoRenta: f.tipoRenta,
        estado: f.estado,
        plazoMeses: f.plazoMeses,
        tasaObjetivo: f.tasaObjetivo.toFixed(2),
        fechaInicio: f.fechaInicio.toISOString(),
      }))}
      reportes={reportes.map((r) => ({
        id: r.id,
        fondoId: r.fondoId,
        fondoNombre: r.fondo.nombre,
        fondoCodigo: r.fondo.codigo,
        mes: r.mes,
        estado: r.estado,
        publicadoEn: r.publicadoEn ? r.publicadoEn.toISOString() : null,
      }))}
      fondoSeleccionado={{
        id: calculo.fondo.id,
        codigo: calculo.fondo.codigo,
        nombre: calculo.fondo.nombre,
        moneda: calculo.fondo.moneda,
        tipoRenta: calculo.fondo.tipoRenta,
        estado: calculo.fondo.estado,
        plazoMeses: calculo.fondo.plazoMeses,
        tasaObjetivo: calculo.fondo.tasaObjetivo.toFixed(2),
        fechaInicio: calculo.fondo.fechaInicio.toISOString(),
      }}
      mesSeleccionado={mesSeleccionado}
      automaticos={serializarIndicadoresAutomaticos(calculo.automaticos)}
      reporteInicial={reporteInicial}
      resumenPorDefecto={resumenPorDefecto}
      editablesPorDefecto={editablesPorDefecto}
    />
  );
}
