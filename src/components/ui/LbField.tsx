import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import "./ui.css";

export interface LbFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children?: ReactNode;
}

/**
 * Campo de formulario con etiqueta asociada, borde de contraste y mensajes de ayuda o error.
 * Si recibe `children`, envuelve controles personalizados (por ejemplo `select` o `textarea`).
 *
 * @example
 * ```tsx
 * <LbField label="Código del fondo" placeholder="FND-AND-01" hint="Identificador interno." />
 *
 * <LbField label="Moneda" error="Selecciona una moneda válida.">
 *   <select defaultValue="PEN" aria-invalid="true">
 *     <option value="PEN">Soles (PEN)</option>
 *     <option value="USD">Dólares (USD)</option>
 *   </select>
 * </LbField>
 * ```
 */
export function LbField({
  id,
  label,
  hint,
  error,
  required,
  className,
  children,
  ...inputProps
}: LbFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const wrapperClass = ["lb-field", className].filter(Boolean).join(" ");

  return (
    <div className={wrapperClass}>
      <label htmlFor={fieldId} className="lb-field-label">
        {label}
        {required ? (
          <span className="lb-field-required" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children ? (
        children
      ) : (
        <input
          id={fieldId}
          required={required}
          className="lb-field-control"
          aria-describedby={describedBy}
          aria-invalid={error ? true : inputProps["aria-invalid"]}
          {...inputProps}
        />
      )}
      {hint ? (
        <p id={hintId} className="lb-field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="lb-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
