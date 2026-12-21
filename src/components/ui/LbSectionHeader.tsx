import type { ReactNode } from "react";
import "./ui.css";

export interface LbSectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  as?: "h1" | "h2";
  className?: string;
}

/**
 * Encabezado de página o bloque con tipografía Michroma en título principal (`h1`)
 * y Poppins en subtítulos (`h2`) y textos de apoyo.
 *
 * @example
 * ```tsx
 * <LbSectionHeader
 *   eyebrow="Backoffice"
 *   title="Todos los fondos"
 *   description="Cierre noviembre 2026 · datos ficticios"
 *   actions={<LbButton href="/backoffice/importar">Importar cuotas</LbButton>}
 * />
 * ```
 */
export function LbSectionHeader({
  eyebrow,
  title,
  description,
  actions,
  as = "h1",
  className,
}: LbSectionHeaderProps) {
  const wrapperClass = ["lb-section-header", className].filter(Boolean).join(" ");
  const titleClass = as === "h2" ? "lb-section-title lb-section-title--sub" : "lb-section-title";

  return (
    <header className={wrapperClass}>
      <div className="lb-section-header-copy">
        {eyebrow ? <span className="lb-section-eyebrow">{eyebrow}</span> : null}
        {as === "h1" ? (
          <h1 className={titleClass}>{title}</h1>
        ) : (
          <h2 className={titleClass}>{title}</h2>
        )}
        {description ? <p className="lb-section-description">{description}</p> : null}
      </div>
      {actions ? <div className="lb-section-actions">{actions}</div> : null}
    </header>
  );
}
