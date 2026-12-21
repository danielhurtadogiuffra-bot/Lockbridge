import type {
  HTMLAttributes,
  ReactNode,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";
import "./ui.css";

export interface LbTableProps extends TableHTMLAttributes<HTMLTableElement> {
  title?: string;
  meta?: string;
  footer?: ReactNode;
  caption?: string;
  containerClassName?: string;
  children: ReactNode;
}

/**
 * Tabla contenida en tarjeta con desplazamiento horizontal seguro en pantallas móviles.
 *
 * @example
 * ```tsx
 * <LbTable title="Operaciones del fondo" caption="Lista de operaciones vigentes">
 *   <LbTableHead>
 *     <LbTableRow>
 *       <LbTableHeaderCell>Operación</LbTableHeaderCell>
 *       <LbTableHeaderCell align="right">Monto</LbTableHeaderCell>
 *     </LbTableRow>
 *   </LbTableHead>
 *   <LbTableBody>
 *     <LbTableRow>
 *       <LbTableCell strong>Capital de trabajo</LbTableCell>
 *       <LbTableCell align="right">S/ 1,200,000.00</LbTableCell>
 *     </LbTableRow>
 *   </LbTableBody>
 * </LbTable>
 * ```
 */
export function LbTable({
  title,
  meta,
  footer,
  caption,
  containerClassName,
  className,
  children,
  ...rest
}: LbTableProps) {
  const cardClasses = ["lb-table-card", containerClassName].filter(Boolean).join(" ");
  const tableClasses = ["lb-table", className].filter(Boolean).join(" ");

  return (
    <div className={cardClasses}>
      {title || meta ? (
        <div className="lb-table-card-header">
          {title ? <h3 className="lb-table-card-title">{title}</h3> : null}
          {meta ? <span className="lb-table-card-meta">{meta}</span> : null}
        </div>
      ) : null}
      <div className="lb-table-scroll">
        <table className={tableClasses} {...rest}>
          {caption ? <caption className="lb-sr-only">{caption}</caption> : null}
          {children}
        </table>
      </div>
      {footer ? <div className="lb-table-card-footer">{footer}</div> : null}
    </div>
  );
}

export function LbTableHead({ children, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...rest}>{children}</thead>;
}

export function LbTableBody({ children, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...rest}>{children}</tbody>;
}

export function LbTableRow({ children, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...rest}>{children}</tr>;
}

export interface LbTableHeaderCellProps extends ThHTMLAttributes<HTMLTableCellElement> {
  align?: "left" | "right" | "center";
}

export function LbTableHeaderCell({
  align = "left",
  scope = "col",
  className,
  children,
  ...rest
}: LbTableHeaderCellProps) {
  const classes = [
    align === "right" ? "lb-table-cell--right" : "",
    align === "center" ? "lb-table-cell--center" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <th scope={scope} className={classes || undefined} {...rest}>
      {children}
    </th>
  );
}

export interface LbTableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  align?: "left" | "right" | "center";
  strong?: boolean;
  muted?: boolean;
  wrap?: boolean;
}

export function LbTableCell({
  align = "left",
  strong = false,
  muted = false,
  wrap = false,
  className,
  children,
  ...rest
}: LbTableCellProps) {
  const classes = [
    align === "right" ? "lb-table-cell--right" : "",
    align === "center" ? "lb-table-cell--center" : "",
    strong ? "lb-table-cell--strong" : "",
    muted ? "lb-table-cell--muted" : "",
    wrap ? "lb-table-cell--wrap" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <td className={classes || undefined} {...rest}>
      {children}
    </td>
  );
}
