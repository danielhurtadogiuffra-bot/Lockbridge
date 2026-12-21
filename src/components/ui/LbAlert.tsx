import type { HTMLAttributes, ReactNode } from "react";
import "./ui.css";

export type LbAlertVariant = "success" | "warning" | "danger" | "info" | "neutral";

export interface LbAlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: LbAlertVariant;
  title?: string;
  children: ReactNode;
}

/**
 * Aviso contextual para estados vacíos, confirmaciones, notas operativas o errores.
 *
 * @example
 * ```tsx
 * <LbAlert variant="info" title="Sin fondos asignados">
 *   Solicita a administración la asignación de al menos un fondo para comenzar.
 * </LbAlert>
 * ```
 */
export function LbAlert({
  variant = "info",
  title,
  className,
  role,
  children,
  ...rest
}: LbAlertProps) {
  const classes = ["lb-alert", `lb-alert--${variant}`, className].filter(Boolean).join(" ");
  const ariaRole = role ?? (variant === "danger" || variant === "warning" ? "alert" : "status");

  return (
    <div className={classes} role={ariaRole} {...rest}>
      {title ? <p className="lb-alert-title">{title}</p> : null}
      <div className="lb-alert-body">{children}</div>
    </div>
  );
}
