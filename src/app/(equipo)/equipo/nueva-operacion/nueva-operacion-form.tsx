"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { LbAlert, LbButton, LbField } from "@/components/ui";
import {
  DESCRIPCION_TIPO_OPERACION_ORG,
  ETIQUETA_TIPO_OPERACION_ORG,
  NOMBRE_SIN_FONDO,
  SIN_FONDO_ID,
  TIPOS_OPERACION_ORIGINACION,
  type MonedaOriginacion,
  type TipoOperacionCodigo,
} from "@/lib/originacion";
import type { OriginadorDTO, UsuarioEquipoOptionDTO } from "@/server/originacion/types";

interface FondoOption {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaOriginacion;
}

export interface NuevaOperacionFormProps {
  fondoInicial: string;
  fondos: readonly FondoOption[];
  originadores: readonly OriginadorDTO[];
  equipoUsuarios: readonly UsuarioEquipoOptionDTO[];
  responsableInicialId: string;
}

export function NuevaOperacionForm({
  fondoInicial,
  fondos,
  originadores,
  equipoUsuarios,
  responsableInicialId,
}: NuevaOperacionFormProps) {
  const router = useRouter();
  const [fondoId, setFondoId] = useState(fondoInicial);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoOperacionCodigo>("PRESTAMO");
  const [moneda, setMoneda] = useState<MonedaOriginacion>(
    fondos.find((f) => f.id === fondoInicial)?.moneda ?? "USD",
  );
  const [monto, setMonto] = useState("");
  const [responsableId, setResponsableId] = useState(responsableInicialId);
  const [plazoMeses, setPlazoMeses] = useState("");
  const [tasaAnual, setTasaAnual] = useState("");
  const [garantiaResumen, setGarantiaResumen] = useState("");
  const [proximaAccion, setProximaAccion] = useState("Solicitar información inicial de la empresa");

  const [modoOriginador, setModoOriginador] = useState<"existente" | "nuevo">(
    originadores.length > 0 ? "existente" : "nuevo",
  );
  const [originadorId, setOriginadorId] = useState(originadores[0]?.id ?? "");
  const [razonSocial, setRazonSocial] = useState("");
  const [ruc, setRuc] = useState("");
  const [contactoNombre, setContactoNombre] = useState("");
  const [contactoCorreo, setContactoCorreo] = useState("");
  const [contactoTelefono, setContactoTelefono] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function manejarCambioFondo(nuevoFondo: string) {
    setFondoId(nuevoFondo);
    const fondoEncontrado = fondos.find((f) => f.id === nuevoFondo);
    if (fondoEncontrado) {
      setMoneda(fondoEncontrado.moneda);
    }
  }

  async function manejarSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      const payload = {
        fondoId: fondoId === SIN_FONDO_ID ? null : fondoId,
        nombre,
        tipo,
        monto,
        moneda,
        responsableId: responsableId || null,
        plazoMeses: plazoMeses || null,
        tasaAnual: tasaAnual || null,
        garantiaResumen: garantiaResumen || null,
        proximaAccion: proximaAccion || null,
        ...(modoOriginador === "nuevo"
          ? {
              nuevoOriginador: {
                razonSocial,
                ruc,
                contactoNombre,
                contactoCorreo,
                contactoTelefono: contactoTelefono || null,
              },
            }
          : { originadorId }),
      };

      const res = await fetch("/equipo/api/operaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "No se pudo crear la operación.");
        setEnviando(false);
        return;
      }

      router.push(`/equipo/operaciones/${encodeURIComponent(data.id)}`);
      router.refresh();
    } catch {
      setError("Ocurrió un error de conexión. Intenta nuevamente.");
      setEnviando(false);
    }
  }

  return (
    <form className="lb-eq-card" onSubmit={manejarSubmit}>
      {error ? (
        <LbAlert variant="danger" title="Revisa los datos">
          {error}
        </LbAlert>
      ) : null}

      <fieldset className="lb-eq-block" style={{ border: "none", padding: 0, margin: 0 }}>
        <legend className="lb-eq-block-title" style={{ marginBottom: "var(--space-2)" }}>
          Tipo de operación
        </legend>
        <div className="lb-eq-type-grid" role="radiogroup" aria-label="Tipo de operación">
          {TIPOS_OPERACION_ORIGINACION.map((opcion) => {
            const activo = tipo === opcion;
            return (
              <button
                key={opcion}
                type="button"
                role="radio"
                aria-checked={activo}
                className={activo ? "lb-eq-type-card lb-eq-type-card--selected" : "lb-eq-type-card"}
                onClick={() => setTipo(opcion)}
              >
                <span className="lb-eq-type-title">{ETIQUETA_TIPO_OPERACION_ORG[opcion]}</span>
                <span className="lb-eq-type-desc">{DESCRIPCION_TIPO_OPERACION_ORG[opcion]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="lb-eq-form-grid">
        <LbField
          id="op-nombre"
          label="Nombre de la operación"
          placeholder="Ej. Residencial Miraflores Etapa II"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          required
          className="lb-eq-span-2"
        />

        <LbField id="op-fondo" label="Fondo destino" required>
          <select
            id="op-fondo"
            className="lb-field-control"
            value={fondoId}
            onChange={(e) => manejarCambioFondo(e.target.value)}
          >
            {fondos.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nombre} ({f.moneda})
              </option>
            ))}
            <option value={SIN_FONDO_ID}>{NOMBRE_SIN_FONDO}</option>
          </select>
        </LbField>

        <LbField id="op-responsable" label="Responsable">
          <select
            id="op-responsable"
            className="lb-field-control"
            value={responsableId}
            onChange={(e) => setResponsableId(e.target.value)}
          >
            <option value="">Sin asignar</option>
            {equipoUsuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre} ({u.rol})
              </option>
            ))}
          </select>
        </LbField>

        <LbField
          id="op-monto"
          label="Monto solicitado"
          type="text"
          inputMode="decimal"
          placeholder="1500000.00"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          required
        />

        <LbField id="op-moneda" label="Moneda" required>
          <select
            id="op-moneda"
            className="lb-field-control"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value as MonedaOriginacion)}
          >
            <option value="USD">Dólares (USD)</option>
            <option value="PEN">Soles (PEN)</option>
          </select>
        </LbField>

        <LbField
          id="op-plazo"
          label="Plazo estimado (meses)"
          type="number"
          min={1}
          max={600}
          placeholder="24"
          value={plazoMeses}
          onChange={(e) => setPlazoMeses(e.target.value)}
        />

        <LbField
          id="op-tasa"
          label="Rentabilidad objetivo anual (%)"
          type="text"
          inputMode="decimal"
          placeholder="11.50"
          value={tasaAnual}
          onChange={(e) => setTasaAnual(e.target.value)}
        />

        <LbField
          id="op-garantia"
          label="Resumen de garantías"
          placeholder="Ej. Fideicomiso en garantía sobre terreno e hipoteca de primer rango"
          value={garantiaResumen}
          onChange={(e) => setGarantiaResumen(e.target.value)}
          className="lb-eq-span-2"
        />

        <LbField
          id="op-proxima"
          label="Próxima acción"
          value={proximaAccion}
          onChange={(e) => setProximaAccion(e.target.value)}
          className="lb-eq-span-2"
        />
      </div>

      <section className="lb-eq-block" aria-labelledby="titulo-originador">
        <div className="lb-eq-block-header">
          <h2 id="titulo-originador" className="lb-eq-block-title">
            Empresa originadora
          </h2>
          {originadores.length > 0 ? (
            <div className="lb-eq-form-actions">
              <LbButton
                variant={modoOriginador === "existente" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setModoOriginador("existente")}
              >
                Seleccionar existente
              </LbButton>
              <LbButton
                variant={modoOriginador === "nuevo" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setModoOriginador("nuevo")}
              >
                Registrar nuevo originador
              </LbButton>
            </div>
          ) : null}
        </div>

        {modoOriginador === "existente" && originadores.length > 0 ? (
          <LbField id="op-originador-existente" label="Originador registrado" required>
            <select
              id="op-originador-existente"
              className="lb-field-control"
              value={originadorId}
              onChange={(e) => setOriginadorId(e.target.value)}
            >
              {originadores.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.razonSocial} · RUC {o.ruc}
                </option>
              ))}
            </select>
          </LbField>
        ) : (
          <div className="lb-eq-form-grid">
            <LbField
              id="orig-razon"
              label="Razón social"
              placeholder="Ej. Inmobiliaria Costa Sur S.A.C."
              value={razonSocial}
              onChange={(e) => setRazonSocial(e.target.value)}
              required
            />
            <LbField
              id="orig-ruc"
              label="RUC (11 dígitos)"
              placeholder="20601234567"
              inputMode="numeric"
              maxLength={11}
              value={ruc}
              onChange={(e) => setRuc(e.target.value.replace(/\D+/g, ""))}
              required
            />
            <LbField
              id="orig-contacto"
              label="Nombre del contacto"
              placeholder="Ej. Mariana Delgado"
              value={contactoNombre}
              onChange={(e) => setContactoNombre(e.target.value)}
              required
            />
            <LbField
              id="orig-correo"
              label="Correo de contacto"
              type="email"
              placeholder="contacto@empresa-ficticia.pe"
              value={contactoCorreo}
              onChange={(e) => setContactoCorreo(e.target.value)}
              required
            />
            <LbField
              id="orig-telefono"
              label="Teléfono (opcional)"
              placeholder="+51 999 000 000"
              value={contactoTelefono}
              onChange={(e) => setContactoTelefono(e.target.value)}
            />
          </div>
        )}
      </section>

      <div className="lb-eq-form-actions">
        <LbButton type="submit" variant="primary" disabled={enviando}>
          {enviando ? "Creando operación..." : "Crear operación"}
        </LbButton>
        <LbButton href={`/equipo?fondo=${encodeURIComponent(fondoInicial)}`} variant="ghost">
          Cancelar
        </LbButton>
      </div>
    </form>
  );
}
