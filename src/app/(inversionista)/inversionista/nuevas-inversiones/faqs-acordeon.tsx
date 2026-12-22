"use client";

import { useState } from "react";
import type { PreguntaFrecuenteItem } from "@/lib/catalogo";

export interface FaqsAcordeonProps {
  preguntas: readonly PreguntaFrecuenteItem[];
}

export function FaqsAcordeon({ preguntas }: FaqsAcordeonProps) {
  const [abiertoIdx, setAbiertoIdx] = useState<number | null>(preguntas.length > 0 ? 0 : null);

  if (preguntas.length === 0) {
    return (
      <p className="lb-cat-empty-text">
        Aún no se han registrado preguntas frecuentes para este fondo.
      </p>
    );
  }

  return (
    <div className="lb-cat-faq-list">
      {preguntas.map((item, idx) => {
        const abierto = abiertoIdx === idx;
        const panelId = `faq-panel-${idx}`;
        const triggerId = `faq-trigger-${idx}`;

        return (
          <div key={`${item.pregunta}-${idx}`} className="lb-cat-faq-item">
            <button
              id={triggerId}
              type="button"
              className="lb-cat-faq-trigger"
              aria-expanded={abierto}
              aria-controls={panelId}
              onClick={() => setAbiertoIdx(abierto ? null : idx)}
            >
              <span>{item.pregunta}</span>
              <span aria-hidden="true">{abierto ? "−" : "+"}</span>
            </button>
            {abierto ? (
              <div id={panelId} role="region" aria-labelledby={triggerId}>
                <p className="lb-cat-faq-answer">{item.respuesta}</p>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
