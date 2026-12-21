import type { Metadata } from "next";
import { RegistroForm } from "./registro-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Crear cuenta",
  description:
    "Abre tu cuenta en línea y completa tu ficha de registro, perfil de inversionista y cuenta de pagos.",
};

export default function RegistroPage() {
  return (
    <div className="lb-pub-grid">
      <aside className="lb-pub-aside" aria-label="Resumen del proceso de apertura">
        <span className="lb-pub-eyebrow">Lockbridge Capital · Apertura de cuenta</span>
        <h2 className="lb-pub-aside-title">
          Inversión respaldada por activos reales, gestionada con rigor
        </h2>
        <p className="lb-pub-aside-text">
          Abre tu cuenta en línea antes de elegir un fondo. Revisas la información completa de cada
          operación, sus garantías y su cronograma a tu propio ritmo.
        </p>

        <ol className="lb-pub-steps">
          <li className="lb-pub-step">
            <span className="lb-pub-step-num" aria-hidden="true">
              1
            </span>
            <span>
              <strong>Crea tu cuenta y confirma tu correo</strong>
              Recibes un enlace de un solo uso para validar tu dirección.
            </span>
          </li>
          <li className="lb-pub-step">
            <span className="lb-pub-step-num" aria-hidden="true">
              2
            </span>
            <span>
              <strong>Ficha, perfil y cuenta de pagos</strong>
              Completas tus datos PLAFT, el cuestionario de perfil y tu cuenta bancaria titular.
            </span>
          </li>
          <li className="lb-pub-step">
            <span className="lb-pub-step-num" aria-hidden="true">
              3
            </span>
            <span>
              <strong>Revisión y acceso a fondos</strong>
              Cumplimiento revisa tu expediente antes de habilitar tu condición de partícipe.
            </span>
          </li>
        </ol>
      </aside>

      <RegistroForm />
    </div>
  );
}
