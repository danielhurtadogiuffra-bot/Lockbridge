"use client";

import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import "./ui.css";

export interface LbTabItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface LbTabsProps {
  items: readonly LbTabItem[];
  defaultTabId?: string;
  ariaLabel: string;
  className?: string;
}

/**
 * Pestañas accesibles (WAI-ARIA) con navegación por teclado (flechas, Inicio y Fin).
 *
 * @example
 * ```tsx
 * <LbTabs
 *   ariaLabel="Secciones del fondo"
 *   items={[
 *     { id: "resumen", label: "Resumen", content: <p>Indicadores principales.</p> },
 *     { id: "participes", label: "Partícipes", content: <p>Lista de suscripciones.</p> },
 *   ]}
 * />
 * ```
 */
export function LbTabs({ items, defaultTabId, ariaLabel, className }: LbTabsProps) {
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const initialId =
    defaultTabId && items.some((item) => item.id === defaultTabId)
      ? defaultTabId
      : (items[0]?.id ?? "");
  const [activeId, setActiveId] = useState(initialId);

  const wrapperClass = ["lb-tabs", className].filter(Boolean).join(" ");

  function activarPorIndice(index: number) {
    const objetivo = items[index];
    if (!objetivo) return;
    setActiveId(objetivo.id);
    tabRefs.current[index]?.focus();
  }

  function manejarTeclado(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (items.length === 0) return;

    if (event.key === "ArrowRight") {
      event.preventDefault();
      activarPorIndice((index + 1) % items.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      activarPorIndice((index - 1 + items.length) % items.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      activarPorIndice(0);
    } else if (event.key === "End") {
      event.preventDefault();
      activarPorIndice(items.length - 1);
    }
  }

  const activeItem = items.find((item) => item.id === activeId) ?? items[0];

  return (
    <div className={wrapperClass}>
      <div role="tablist" aria-label={ariaLabel} className="lb-tablist">
        {items.map((item, index) => {
          const isSelected = activeItem?.id === item.id;
          const tabDomId = `${baseId}-tab-${item.id}`;
          const panelDomId = `${baseId}-panel-${item.id}`;

          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={tabDomId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelDomId}
              tabIndex={isSelected ? 0 : -1}
              className="lb-tab"
              onClick={() => setActiveId(item.id)}
              onKeyDown={(event) => manejarTeclado(event, index)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {activeItem ? (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="lb-tabpanel"
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}
