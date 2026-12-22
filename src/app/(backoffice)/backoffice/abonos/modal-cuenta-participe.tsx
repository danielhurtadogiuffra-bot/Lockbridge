"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LbAlert, LbButton, LbField } from "@/components/ui";
import {
  ETIQUETA_TIPO_CUENTA,
  type MonedaCodigo,
  type TipoCuentaBancariaCodigo,
} from "@/lib/abonos";

export interface ParticipeModalObjetivo {
  id: string;
  nombre: string;
  documentoEnmascarado: string;
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancariaCodigo | null;
  monedaCuentaAbono: MonedaCodigo | null;
  cuentaEnmascarada: string | null;
}

export interface ParticipeActualizadoPayload {
  id: string;
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancariaCodigo | null;
  monedaCuentaAbono: MonedaCodigo | null;
  cuentaEnmascarada: string | null;
  fondosIds: string[];
  tieneAbonosProgramados: boolean;
}

interface ModalCuentaParticipeProps {
  participe: ParticipeModalObjetivo;
  monedaSugerida?: MonedaCodigo;
  onCerrar: () => void;
  onGuardado: (participe: ParticipeActualizadoPayload) => void;
}

const BANCOS_PERU = [
  "Interbank",
  "BCP",
  "BBVA",
  "Scotiabank",
  "BanBif",
  "Banco Pichincha",
] as const;

export function ModalCuentaParticipe({
  participe,
  monedaSugerida,
  onCerrar,
  onGuardado,
}: ModalCuentaParticipeProps) {
  const [bancoAbono, setBancoAbono] = useState(participe.bancoAbono ?? "Interbank");
  const [tipoCuentaAbono, setTipoCuentaAbono] = useState<TipoCuentaBancariaCodigo>(
    participe.tipoCuentaAbono ?? "CORRIENTE",
  );
  const [monedaCuentaAbono, setMonedaCuentaAbono] = useState<MonedaCodigo>(
    participe.monedaCuentaAbono ?? monedaSugerida ?? "PEN",
  );
  const [numeroCuentaAbono, setNumeroCuentaAbono] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function manejarTecla(evento: KeyboardEvent) {
      if (evento.key === "Escape" && !guardando) {
        onCerrar();
      }
    }
    window.addEventListener("keydown", manejarTecla);
    return () => window.removeEventListener("keydown", manejarTecla);
  }, [guardando, onCerrar]);

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/participes/${encodeURIComponent(participe.id)}/cuenta`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bancoAbono,
            tipoCuentaAbono,
            monedaCuentaAbono,
            numeroCuentaAbono,
          }),
        },
      );

      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        participe?: ParticipeActualizadoPayload;
      };

      if (!respuesta.ok || !data.participe) {
        setError(data.error ?? "No se pudo guardar la cuenta bancaria de abono.");
        return;
      }

      onGuardado(data.participe);
    } catch {
      setError("Ocurrió un error de conexión al guardar la cuenta bancaria.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className="lb-abn-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-cuenta-titulo"
      onClick={(evento) => {
        if (evento.target === evento.currentTarget && !guardando) {
          onCerrar();
        }
      }}
    >
      <div className="lb-abn-modal">
        <div className="lb-abn-modal-header">
          <div>
            <h2 id="modal-cuenta-titulo" className="lb-abn-modal-title">
              {participe.cuentaEnmascarada
                ? "Actualizar cuenta de abono"
                : "Registrar cuenta de abono"}
            </h2>
            <p className="lb-abn-modal-sub">
              {participe.nombre} · {participe.documentoEnmascarado}
              {participe.cuentaEnmascarada ? ` · Actual: ${participe.cuentaEnmascarada}` : ""}
            </p>
          </div>
          <LbButton variant="ghost" size="sm" onClick={onCerrar} disabled={guardando}>
            Cerrar
          </LbButton>
        </div>

        <form className="lb-abn-modal-form" onSubmit={manejarEnvio}>
          {error ? (
            <LbAlert variant="danger" title="No se pudo guardar la cuenta">
              {error}
            </LbAlert>
          ) : null}

          <LbField id="cuenta-banco" label="Banco de destino" required>
            <input
              id="cuenta-banco"
              list="bancos-peru-sugeridos"
              className="lb-field-control"
              value={bancoAbono}
              onChange={(evento) => setBancoAbono(evento.target.value)}
              placeholder="Ej. Interbank"
              required
            />
            <datalist id="bancos-peru-sugeridos">
              {BANCOS_PERU.map((banco) => (
                <option key={banco} value={banco} />
              ))}
            </datalist>
          </LbField>

          <LbField id="cuenta-tipo" label="Tipo de cuenta" required>
            <select
              id="cuenta-tipo"
              className="lb-field-control"
              value={tipoCuentaAbono}
              onChange={(evento) =>
                setTipoCuentaAbono(evento.target.value as TipoCuentaBancariaCodigo)
              }
              required
            >
              {(Object.keys(ETIQUETA_TIPO_CUENTA) as TipoCuentaBancariaCodigo[]).map((tipo) => (
                <option key={tipo} value={tipo}>
                  {ETIQUETA_TIPO_CUENTA[tipo]}
                </option>
              ))}
            </select>
          </LbField>

          <LbField id="cuenta-moneda" label="Moneda de la cuenta" required>
            <select
              id="cuenta-moneda"
              className="lb-field-control"
              value={monedaCuentaAbono}
              onChange={(evento) => setMonedaCuentaAbono(evento.target.value as MonedaCodigo)}
              required
            >
              <option value="PEN">Soles (PEN)</option>
              <option value="USD">Dólares (USD)</option>
            </select>
          </LbField>

          <LbField
            id="cuenta-numero"
            label="Número de cuenta o CCI"
            required
            hint={
              tipoCuentaAbono === "CCI"
                ? "Ingresa los 20 dígitos del CCI. Usa solo datos ficticios en entorno de desarrollo."
                : "Solo dígitos, espacios o guiones. En pantalla solo se mostrará enmascarado."
            }
          >
            <input
              id="cuenta-numero"
              className="lb-field-control"
              value={numeroCuentaAbono}
              onChange={(evento) => setNumeroCuentaAbono(evento.target.value)}
              placeholder={tipoCuentaAbono === "CCI" ? "00389800000000000001" : "898-3000000001"}
              autoComplete="off"
              required
            />
          </LbField>

          <div className="lb-abn-modal-footer">
            <LbButton variant="secondary" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </LbButton>
            <LbButton type="submit" variant="primary" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar cuenta"}
            </LbButton>
          </div>
        </form>
      </div>
    </div>
  );
}
