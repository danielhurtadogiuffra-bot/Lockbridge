"use client";

import { useMemo, useState } from "react";
import {
  ErrorValidacionFichaPublica,
  construirChipsMontoSimulacion,
  formatearMontoCatalogo,
  formatearPorcentajeCatalogo,
  simularRetornoObjetivo,
  type MonedaCatalogo,
  type TipoRentaCatalogo,
} from "@/lib/catalogo";

export interface SimuladorRetornoProps {
  moneda: MonedaCatalogo;
  montoMinimo: string;
  plazoMeses: number;
  rentabilidadObjetivoPct: string;
  tipoRenta: TipoRentaCatalogo;
  frecuenciaPagos: string | null;
}

export function SimuladorRetorno({
  moneda,
  montoMinimo,
  plazoMeses,
  rentabilidadObjetivoPct,
  tipoRenta,
  frecuenciaPagos,
}: SimuladorRetornoProps) {
  const chips = useMemo(() => construirChipsMontoSimulacion(montoMinimo), [montoMinimo]);
  const [montoInput, setMontoInput] = useState<string>(chips[1] ?? montoMinimo);
  const [verCronograma, setVerCronograma] = useState(false);

  const estado = useMemo(() => {
    try {
      const resultado = simularRetornoObjetivo({
        monto: montoInput,
        montoMinimo,
        moneda,
        plazoMeses,
        rentabilidadObjetivoAnualPct: rentabilidadObjetivoPct,
        tipoRenta,
        frecuenciaPagos,
      });
      return { resultado, error: null };
    } catch (error) {
      if (error instanceof ErrorValidacionFichaPublica) {
        return { resultado: null, error: error.message };
      }
      return { resultado: null, error: "Ingresa un monto válido para calcular la simulación." };
    }
  }, [
    montoInput,
    montoMinimo,
    moneda,
    plazoMeses,
    rentabilidadObjetivoPct,
    tipoRenta,
    frecuenciaPagos,
  ]);

  return (
    <section className="lb-cat-panel lb-cat-panel--sim" aria-labelledby="simulador-titulo">
      <div className="lb-cat-panel-head">
        <h2 id="simulador-titulo" className="lb-cat-panel-title">
          Simulador de retorno objetivo
        </h2>
        <span className="lb-cat-panel-meta">
          {formatearPorcentajeCatalogo(rentabilidadObjetivoPct)} anual · {plazoMeses} meses
        </span>
      </div>

      <div className="lb-cat-chips" role="group" aria-label="Montos sugeridos">
        {chips.map((chip) => {
          const activo = montoInput.trim().replaceAll(",", "") === chip;
          return (
            <button
              key={chip}
              type="button"
              className={activo ? "lb-cat-chip lb-cat-chip--active" : "lb-cat-chip"}
              aria-pressed={activo}
              onClick={() => setMontoInput(chip)}
            >
              {formatearMontoCatalogo(chip, moneda, 0)}
            </button>
          );
        })}
      </div>

      <div className="lb-cat-input-group">
        <label htmlFor="simulador-monto" className="lb-cat-label">
          Monto referencial ({moneda}) · mínimo {formatearMontoCatalogo(montoMinimo, moneda, 0)}
        </label>
        <input
          id="simulador-monto"
          type="text"
          inputMode="decimal"
          className="lb-cat-input"
          value={montoInput}
          onChange={(e) => setMontoInput(e.target.value)}
          aria-describedby={estado.error ? "simulador-error" : "simulador-aviso"}
        />
      </div>

      {estado.error ? (
        <p id="simulador-error" className="lb-cat-sim-error" role="alert">
          {estado.error}
        </p>
      ) : null}

      {estado.resultado ? (
        <>
          {estado.resultado.escenarios.length > 0 ? (
            <div className="lb-cat-sim-rows" aria-label="Escenarios referenciales">
              {estado.resultado.escenarios.map((esc) => (
                <div
                  key={esc.id}
                  className={
                    esc.id === "base"
                      ? "lb-cat-sim-row lb-cat-sim-row--highlight"
                      : "lb-cat-sim-row"
                  }
                >
                  <span>
                    {esc.etiqueta} ({formatearPorcentajeCatalogo(esc.tasaAnualPct, 1)} anual)
                  </span>
                  <strong>{formatearMontoCatalogo(esc.totalNeto, moneda)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="lb-cat-sim-rows" aria-live="polite">
              <div className="lb-cat-sim-row">
                <span>Retorno bruto estimado ({estado.resultado.plazoMeses} meses)</span>
                <strong>
                  {formatearMontoCatalogo(estado.resultado.retornoBrutoEstimado, moneda)}
                </strong>
              </div>
              <div className="lb-cat-sim-row">
                <span>
                  Retención referencial IR (
                  {formatearPorcentajeCatalogo(estado.resultado.tasaRetencionIrPct, 0)})
                </span>
                <strong>
                  -{formatearMontoCatalogo(estado.resultado.retencionIrEstimada, moneda)}
                </strong>
              </div>
              <div className="lb-cat-sim-row">
                <span>Retorno neto estimado</span>
                <strong>
                  {formatearMontoCatalogo(estado.resultado.retornoNetoEstimado, moneda)}
                </strong>
              </div>
              <div className="lb-cat-sim-row lb-cat-sim-row--highlight">
                <span>Total estimado (capital más retorno neto)</span>
                <strong>
                  {formatearMontoCatalogo(estado.resultado.totalNetoEstimado, moneda)}
                </strong>
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              className="lb-cat-btn-secondary"
              aria-expanded={verCronograma}
              onClick={() => setVerCronograma((prev) => !prev)}
            >
              {verCronograma
                ? "Ocultar cronograma referencial"
                : `Ver cronograma referencial (${estado.resultado.cronogramaReferencial.length} ${estado.resultado.cronogramaReferencial.length === 1 ? "pago" : "pagos"})`}
            </button>
          </div>

          {verCronograma ? (
            <>
              <div className="lb-cat-table-scroll lb-cat-table-scroll--hide-mobile">
                <table className="lb-cat-table" aria-label="Cronograma referencial de pagos">
                  <thead>
                    <tr>
                      <th scope="col">Periodo</th>
                      <th scope="col" className="lb-cat-num">
                        Interés neto
                      </th>
                      <th scope="col" className="lb-cat-num">
                        Capital
                      </th>
                      <th scope="col" className="lb-cat-num">
                        Total neto
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {estado.resultado.cronogramaReferencial.map((fila) => (
                      <tr key={fila.numero}>
                        <td>{fila.etiquetaPeriodo}</td>
                        <td className="lb-cat-num">
                          {formatearMontoCatalogo(fila.interesNetoIr, moneda)}
                        </td>
                        <td className="lb-cat-num">
                          {formatearMontoCatalogo(fila.capital, moneda)}
                        </td>
                        <td className="lb-cat-num">
                          <strong>{formatearMontoCatalogo(fila.totalNeto, moneda)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="lb-cat-mobile-cards lb-cat-mobile-cards--show-mobile">
                {estado.resultado.cronogramaReferencial.map((fila) => (
                  <div key={`sim-m-${fila.numero}`} className="lb-cat-mobile-card">
                    <div className="lb-cat-mobile-card-row">
                      <strong>{fila.etiquetaPeriodo}</strong>
                      <strong>{formatearMontoCatalogo(fila.totalNeto, moneda)}</strong>
                    </div>
                    <div className="lb-cat-mobile-card-row">
                      <span>Interés neto</span>
                      <strong>{formatearMontoCatalogo(fila.interesNetoIr, moneda)}</strong>
                    </div>
                    <div className="lb-cat-mobile-card-row">
                      <span>Capital</span>
                      <strong>{formatearMontoCatalogo(fila.capital, moneda)}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}

          <p id="simulador-aviso" className="lb-cat-sim-note">
            {estado.resultado.aviso} {estado.resultado.avisoProyeccion}
          </p>
        </>
      ) : null}
    </section>
  );
}
