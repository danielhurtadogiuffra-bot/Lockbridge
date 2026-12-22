"use client";

import { useState, type FormEvent } from "react";
import { LbAlert, LbBadge, LbButton } from "@/components/ui";
import {
  FRECUENCIAS_PAGO,
  formatearFechaCortaCatalogo,
  type MonedaCatalogo,
  type PreguntaFrecuenteItem,
} from "@/lib/catalogo";
import type { FichaPublicaBackofficeDTO } from "@/server/catalogo/types";
import "./ficha-publica.css";

export interface FichaPublicaEditorProps {
  fichaInicial: FichaPublicaBackofficeDTO;
}

export function FichaPublicaEditor({ fichaInicial }: FichaPublicaEditorProps) {
  const [ficha, setFicha] = useState<FichaPublicaBackofficeDTO>(fichaInicial);
  const [publicado, setPublicado] = useState(fichaInicial.publicado);
  const [resumenCorto, setResumenCorto] = useState(fichaInicial.resumenCorto);
  const [tesis, setTesis] = useState(fichaInicial.tesis);
  const [estructura, setEstructura] = useState(fichaInicial.estructura);
  const [montoMinimo, setMontoMinimo] = useState(fichaInicial.montoMinimo);
  const [moneda, setMoneda] = useState<MonedaCatalogo>(fichaInicial.moneda);
  const [rentabilidadObjetivoPct, setRentabilidadObjetivoPct] = useState(
    fichaInicial.rentabilidadObjetivoPct,
  );
  const [plazoMeses, setPlazoMeses] = useState(String(fichaInicial.plazoMeses));
  const [frecuenciaPagos, setFrecuenciaPagos] = useState(fichaInicial.frecuenciaPagos);
  const [trackRecordResumen, setTrackRecordResumen] = useState(fichaInicial.trackRecordResumen);
  const [faqs, setFaqs] = useState<PreguntaFrecuenteItem[]>(fichaInicial.preguntasFrecuentes);

  const [guardando, setGuardando] = useState(false);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  function actualizarFaq(idx: number, campo: "pregunta" | "respuesta", valor: string) {
    setFaqs((actuales) =>
      actuales.map((item, i) => (i === idx ? { ...item, [campo]: valor } : item)),
    );
  }

  function agregarFaq() {
    setFaqs((actuales) => [...actuales, { pregunta: "", respuesta: "" }]);
  }

  function quitarFaq(idx: number) {
    setFaqs((actuales) => actuales.filter((_, i) => i !== idx));
  }

  async function manejarGuardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardando(true);
    setMensajeOk(null);
    setMensajeError(null);

    try {
      const respuesta = await fetch(
        `/backoffice/fondos/${encodeURIComponent(ficha.fondoId)}/api/ficha-publica`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            publicado,
            resumenCorto,
            tesis,
            estructura,
            preguntasFrecuentes: faqs,
            montoMinimo,
            moneda,
            rentabilidadObjetivoPct,
            plazoMeses: Number.parseInt(plazoMeses, 10),
            trackRecordResumen,
            frecuenciaPagos,
          }),
        },
      );

      const data = (await respuesta.json().catch(() => null)) as {
        ficha?: FichaPublicaBackofficeDTO;
        error?: string;
      } | null;

      if (!respuesta.ok || !data?.ficha) {
        setMensajeError(data?.error ?? "No se pudo guardar la ficha pública.");
        return;
      }

      setFicha(data.ficha);
      setPublicado(data.ficha.publicado);
      setResumenCorto(data.ficha.resumenCorto);
      setTesis(data.ficha.tesis);
      setEstructura(data.ficha.estructura);
      setMontoMinimo(data.ficha.montoMinimo);
      setMoneda(data.ficha.moneda);
      setRentabilidadObjetivoPct(data.ficha.rentabilidadObjetivoPct);
      setPlazoMeses(String(data.ficha.plazoMeses));
      setFrecuenciaPagos(data.ficha.frecuenciaPagos);
      setTrackRecordResumen(data.ficha.trackRecordResumen);
      setFaqs(data.ficha.preguntasFrecuentes);
      setMensajeOk(
        data.ficha.publicado
          ? "Ficha pública guardada y publicada en el catálogo para inversionistas con sesión."
          : "Ficha pública guardada como oculta (no visible en el catálogo).",
      );
    } catch {
      setMensajeError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="lb-bo-card" aria-labelledby="ficha-publica-heading">
      <div className="lb-fp-header-row">
        <div>
          <h2 id="ficha-publica-heading" className="lb-bo-card-title">
            Contenido publicable del fondo
          </h2>
          <p className="lb-fp-meta">
            Solo visible para inversionistas con sesión activa. La ficha completa requiere alta
            aprobada por cumplimiento.
          </p>
        </div>
        <LbBadge variant={ficha.publicado ? "success" : "neutral"}>
          {ficha.publicado ? "Publicado en catálogo" : "Oculto"}
        </LbBadge>
      </div>

      {ficha.publicadoEnIso || ficha.actualizadoPorCorreo ? (
        <p className="lb-fp-meta">
          {ficha.publicadoEnIso
            ? `Publicado desde ${formatearFechaCortaCatalogo(ficha.publicadoEnIso)}. `
            : ""}
          {ficha.actualizadoPorCorreo
            ? `Última edición por ${ficha.actualizadoPorCorreo}${ficha.updatedAtIso ? ` el ${formatearFechaCortaCatalogo(ficha.updatedAtIso)}` : ""}.`
            : ""}
        </p>
      ) : null}

      {mensajeError ? <LbAlert variant="danger">{mensajeError}</LbAlert> : null}
      {mensajeOk ? <LbAlert variant="success">{mensajeOk}</LbAlert> : null}

      <form className="lb-fp-form" onSubmit={manejarGuardar}>
        <div className="lb-fp-toggle-card">
          <input
            id="fp-publicado"
            type="checkbox"
            className="lb-fp-checkbox"
            checked={publicado}
            onChange={(e) => setPublicado(e.target.checked)}
          />
          <div className="lb-fp-toggle-copy">
            <label htmlFor="fp-publicado" className="lb-fp-toggle-title">
              Publicar en el catálogo de nuevas inversiones
            </label>
            <span className="lb-fp-toggle-desc">
              Si está desmarcado, el fondo permanece oculto y devuelve página no encontrada para
              inversionistas. Nunca se muestran datos de otros partícipes.
            </span>
          </div>
        </div>

        <div className="lb-fp-field">
          <label htmlFor="fp-resumen" className="lb-fp-label">
            Resumen corto para tarjeta
          </label>
          <input
            id="fp-resumen"
            type="text"
            className="lb-fp-input"
            maxLength={280}
            value={resumenCorto}
            onChange={(e) => setResumenCorto(e.target.value)}
            placeholder="Ej. Cartera de préstamos respaldados por garantías hipotecarias en Lima."
          />
        </div>

        <div className="lb-fp-grid">
          <div className="lb-fp-field">
            <label htmlFor="fp-monto-minimo" className="lb-fp-label">
              Monto mínimo
            </label>
            <input
              id="fp-monto-minimo"
              type="text"
              inputMode="decimal"
              className="lb-fp-input"
              required
              value={montoMinimo}
              onChange={(e) => setMontoMinimo(e.target.value)}
            />
          </div>

          <div className="lb-fp-field">
            <label htmlFor="fp-moneda" className="lb-fp-label">
              Moneda
            </label>
            <select
              id="fp-moneda"
              className="lb-fp-select"
              value={moneda}
              onChange={(e) => setMoneda(e.target.value === "USD" ? "USD" : "PEN")}
            >
              <option value="PEN">PEN (soles)</option>
              <option value="USD">USD (dólares)</option>
            </select>
          </div>

          <div className="lb-fp-field">
            <label htmlFor="fp-rentabilidad" className="lb-fp-label">
              Rentabilidad objetivo anual (%)
            </label>
            <input
              id="fp-rentabilidad"
              type="text"
              inputMode="decimal"
              className="lb-fp-input"
              required
              value={rentabilidadObjetivoPct}
              onChange={(e) => setRentabilidadObjetivoPct(e.target.value)}
            />
          </div>

          <div className="lb-fp-field">
            <label htmlFor="fp-plazo" className="lb-fp-label">
              Plazo (meses)
            </label>
            <input
              id="fp-plazo"
              type="number"
              min={1}
              max={600}
              className="lb-fp-input"
              required
              value={plazoMeses}
              onChange={(e) => setPlazoMeses(e.target.value)}
            />
          </div>

          <div className="lb-fp-field">
            <label htmlFor="fp-frecuencia" className="lb-fp-label">
              Frecuencia de pagos referencial
            </label>
            <select
              id="fp-frecuencia"
              className="lb-fp-select"
              value={frecuenciaPagos}
              onChange={(e) => setFrecuenciaPagos(e.target.value)}
            >
              <option value="">Selecciona una opción</option>
              {FRECUENCIAS_PAGO.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {opcion}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="lb-fp-field">
          <label htmlFor="fp-tesis" className="lb-fp-label">
            Tesis de inversión
          </label>
          <textarea
            id="fp-tesis"
            className="lb-fp-textarea"
            required
            value={tesis}
            onChange={(e) => setTesis(e.target.value)}
            placeholder="Explica qué financia el fondo, su perfil de riesgo y el respaldo de las operaciones."
          />
        </div>

        <div className="lb-fp-field">
          <label htmlFor="fp-estructura" className="lb-fp-label">
            Estructura del fondo (un paso por línea)
          </label>
          <textarea
            id="fp-estructura"
            className="lb-fp-textarea"
            required
            value={estructura}
            onChange={(e) => setEstructura(e.target.value)}
            placeholder={
              "Partícipes suscriben cuotas del fondo.\nLockbridge Capital administra el patrimonio.\nDesembolso a operaciones respaldadas por garantías."
            }
          />
        </div>

        <div className="lb-fp-field">
          <label htmlFor="fp-track-record" className="lb-fp-label">
            Resumen de track record (opcional)
          </label>
          <textarea
            id="fp-track-record"
            className="lb-fp-textarea"
            value={trackRecordResumen}
            onChange={(e) => setTrackRecordResumen(e.target.value)}
            placeholder="Resumen sobrio de fondos previos liquidados. La ficha añade automáticamente el aviso legal."
          />
        </div>

        <div className="lb-fp-faq-list">
          <div className="lb-fp-header-row">
            <span className="lb-fp-label">Preguntas frecuentes ({faqs.length})</span>
            <LbButton type="button" variant="secondary" size="sm" onClick={agregarFaq}>
              Agregar pregunta
            </LbButton>
          </div>

          {faqs.map((faq, idx) => (
            <div key={idx} className="lb-fp-faq-card">
              <div className="lb-fp-faq-head">
                <span className="lb-fp-meta">Pregunta #{idx + 1}</span>
                <LbButton type="button" variant="ghost" size="sm" onClick={() => quitarFaq(idx)}>
                  Quitar
                </LbButton>
              </div>
              <div className="lb-fp-field">
                <label htmlFor={`fp-faq-q-${idx}`} className="lb-fp-label">
                  Pregunta
                </label>
                <input
                  id={`fp-faq-q-${idx}`}
                  type="text"
                  className="lb-fp-input"
                  value={faq.pregunta}
                  onChange={(e) => actualizarFaq(idx, "pregunta", e.target.value)}
                />
              </div>
              <div className="lb-fp-field">
                <label htmlFor={`fp-faq-a-${idx}`} className="lb-fp-label">
                  Respuesta
                </label>
                <textarea
                  id={`fp-faq-a-${idx}`}
                  className="lb-fp-textarea"
                  value={faq.respuesta}
                  onChange={(e) => actualizarFaq(idx, "respuesta", e.target.value)}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="lb-fp-actions">
          <LbButton type="submit" variant="primary" disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar ficha pública"}
          </LbButton>
        </div>
      </form>
    </section>
  );
}
