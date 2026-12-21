import type { ButtonHTMLAttributes, ReactNode } from "react";
import Link, { type LinkProps } from "next/link";
import "./ui.css";

export type LbButtonVariant = "primary" | "secondary" | "accent" | "ghost";
export type LbButtonSize = "sm" | "md";

interface LbButtonBaseProps {
  variant?: LbButtonVariant;
  size?: LbButtonSize;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

type LbButtonAsButton = LbButtonBaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    href?: undefined;
  };

type LbButtonAsLink = LbButtonBaseProps &
  Omit<LinkProps, "className" | "children"> & {
    href: LinkProps["href"];
    ariaLabel?: string;
  };

export type LbButtonProps = LbButtonAsButton | LbButtonAsLink;

function construirClasesBoton(
  variant: LbButtonVariant,
  size: LbButtonSize,
  fullWidth: boolean,
  className?: string,
): string {
  const clases = ["lb-btn", `lb-btn--${variant}`];
  if (size === "sm") {
    clases.push("lb-btn--sm");
  }
  if (fullWidth) {
    clases.push("lb-btn--full");
  }
  if (className) {
    clases.push(className);
  }
  return clases.join(" ");
}

/**
 * Botón o enlace con estilos del sistema de diseño Lockbridge.
 *
 * @example
 * ```tsx
 * <LbButton variant="primary" onClick={() => console.info("guardar")}>
 *   Guardar cambios
 * </LbButton>
 *
 * <LbButton variant="secondary" size="sm" href="/backoffice">
 *   Ver fondos
 * </LbButton>
 * ```
 */
export function LbButton(props: LbButtonProps) {
  const { variant = "primary", size = "md", fullWidth = false, className, children } = props;
  const classes = construirClasesBoton(variant, size, fullWidth, className);

  if (props.href !== undefined) {
    const {
      href,
      ariaLabel,
      variant: _v,
      size: _s,
      fullWidth: _f,
      className: _c,
      children: _ch,
      ...linkProps
    } = props;
    void _v;
    void _s;
    void _f;
    void _c;
    void _ch;

    return (
      <Link href={href} className={classes} aria-label={ariaLabel} {...linkProps}>
        {children}
      </Link>
    );
  }

  const {
    type = "button",
    variant: _v,
    size: _s,
    fullWidth: _f,
    className: _c,
    children: _ch,
    href: _h,
    ...buttonProps
  } = props;
  void _v;
  void _s;
  void _f;
  void _c;
  void _ch;
  void _h;

  return (
    <button type={type} className={classes} {...buttonProps}>
      {children}
    </button>
  );
}
