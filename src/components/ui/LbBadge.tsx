import type { HTMLAttributes, ReactNode } from "react";
import "./ui.css";

export type LbBadgeVariant = "success" | "warning" | "danger" | "info" | "neutral";

export interface LbBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: LbBadgeVariant;
  children: ReactNode;
}

/**
 * Etiqueta breve de estado con variantes semánticas del sistema Lockbridge.
 *
 * @example
 * ```tsx
 * <LbBadge variant="success">Activo</LbBadge>
 * <LbBadge variant="warning">Por confirmar</LbBadge>
 * <LbBadge variant="danger">Anulado</LbBadge>
 * ```
 */
export function LbBadge({ variant = "neutral", className, children, ...rest }: LbBadgeProps) {
  const classes = ["lb-badge", `lb-badge--${variant}`, className].filter(Boolean).join(" ");
  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  );
}
