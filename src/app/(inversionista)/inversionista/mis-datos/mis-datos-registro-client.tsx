"use client";

import Link from "next/link";
import { type FormEvent, useMemo, useState } from "react";
import { LbAlert, LbBadge, LbButton, LbField, type LbBadgeVariant } from "@/components/ui";
import {
  BANCOS_PERU,
  OPCIONES_MONEDA_CUENTA,
  OPCIONES_ORIGEN_FONDOS,
  OPCIONES_TIPO_CUENTA,
  OPCIONES_TIPO_DOCUMENTO,
  PREGUNTAS_PERFIL_INVERSIONISTA,
  RESPUESTAS_PERFIL_INICIALES,
  calcularPerfilInversionista,
  coincideTitularCuenta,
  enmascararCuentaRegistro,
  formatearFechaCortaRegistro,
  obtenerNombreTitularFicha,
  type EstadoAlta,
  type MisDatosRegistroDTO,
  type MonedaCuenta,
  type OrigenFondos,
  type RespuestasPerfilInversionista,
  type TipoCuentaBancaria,
  type TipoDocumentoCliente,
} from "@/lib/registro";

interface MisDatosRegistroClientProps {
  datosIniciales: MisDatosRegistroDTO;
}

function varianteBadgeEstadoAlta(estado: EstadoAlta): LbBadgeVariant {
  switch (estado) {
    case "APROBADO":
      return "success";
    case "PENDIENTE_VERIFICACION":
      return "info";
    case "OBSERVADO":
      return "warning";
    case "RECHAZADO":
      return "danger";
    case "CORREO_PENDIENTE":
      return "warning";
    default:
      return "neutral";
  }
}

export function MisDatosRegistroClient({ datosIniciales }: MisDatosRegistroClientProps) {
  const [datos, setDatos] = useState<MisDatosRegistroDTO>(datosIniciales);

  // Estado de Ficha de registro de cliente
  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumentoCliente>(
    datosIniciales.ficha?.tipoDocumento ?? "DNI",
  );
  const [numeroDocumento, setNumeroDocumento] = useState(
    datosIniciales.ficha?.numeroDocumento ?? "",
  );
  const [nombres, setNombres] = useState(
    datosIniciales.ficha?.nombres ?? datosIniciales.usuario.nombre.split(/\s+/)[0] ?? "",
  );
  const [apellidos, setApellidos] = useState(
    datosIniciales.ficha?.apellidos ??
      datosIniciales.usuario.nombre.split(/\s+/).slice(1).join(" ") ??
      "",
  );
  const [razonSocial, setRazonSocial] = useState(datosIniciales.ficha?.razonSocial ?? "");
  const [telefono, setTelefono] = useState(datosIniciales.ficha?.telefono ?? "");
  const [direccionCompleta, setDireccionCompleta] = useState(
    datosIniciales.ficha?.direccionCompleta ?? "",
  );
  const [distrito, setDistrito] = useState(datosIniciales.ficha?.distrito ?? "");
  const [ciudad, setCiudad] = useState(datosIniciales.ficha?.ciudad ?? "Lima");
  const [ocupacion, setOcupacion] = useState(datosIniciales.ficha?.ocupacion ?? "");
  const [origenFondos, setOrigenFondos] = useState<OrigenFondos>(
    datosIniciales.ficha?.origenFondos ?? "INGRESOS_TRABAJO",
  );
  const [origenFondosDetalle, setOrigenFondosDetalle] = useState(
    datosIniciales.ficha?.origenFondosDetalle ?? "",
  );
  const [esPep, setEsPep] = useState(datosIniciales.ficha?.esPep ?? false);
  const [pepDetalle, setPepDetalle] = useState(datosIniciales.ficha?.pepDetalle ?? "");

  const [guardandoFicha, setGuardandoFicha] = useState(false);
  const [errorFicha, setErrorFicha] = useState<string | null>(null);
  const [exitoFicha, setExitoFicha] = useState<string | null>(null);

  // Estado de Perfil de inversionista
  const [respuestasPerfil, setRespuestasPerfil] = useState<RespuestasPerfilInversionista>(
    datosIniciales.perfil?.respuestas ?? RESPUESTAS_PERFIL_INICIALES,
  );
  const [esCalificadoDeclarado, setEsCalificadoDeclarado] = useState(
    datosIniciales.perfil?.esCalificadoDeclarado ?? false,
  );
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [errorPerfil, setErrorPerfil] = useState<string | null>(null);
  const [exitoPerfil, setExitoPerfil] = useState<string | null>(null);

  // Estado de Cuenta de pagos
  const titularSugeridoInicial =
    datosIniciales.ficha?.titularCuentaPago ??
    (datosIniciales.ficha ? obtenerNombreTitularFicha(datosIniciales.ficha) : null) ??
    "";
  const [bancoPago, setBancoPago] = useState(datosIniciales.ficha?.bancoPago ?? BANCOS_PERU[0]);
  const [tipoCuentaPago, setTipoCuentaPago] = useState<TipoCuentaBancaria>(
    datosIniciales.ficha?.tipoCuentaPago ?? "AHORROS",
  );
  const [monedaCuentaPago, setMonedaCuentaPago] = useState<MonedaCuenta>(
    datosIniciales.ficha?.monedaCuentaPago ?? "USD",
  );
  const [numeroCuentaPago, setNumeroCuentaPago] = useState(
    datosIniciales.ficha?.numeroCuentaPago ?? "",
  );
  const [cciPago, setCciPago] = useState(datosIniciales.ficha?.cciPago ?? "");
  const [titularCuentaPago, setTitularCuentaPago] = useState(titularSugeridoInicial);
  const [titularidadConfirmada, setTitularidadConfirmada] = useState(
    datosIniciales.ficha?.titularidadConfirmada ?? false,
  );
  const [guardandoCuenta, setGuardandoCuenta] = useState(false);
  const [errorCuenta, setErrorCuenta] = useState<string | null>(null);
  const [exitoCuenta, setExitoCuenta] = useState<string | null>(null);

  // Acciones globales de alta
  const [enviandoRevision, setEnviandoRevision] = useState(false);
  const [errorRevision, setErrorRevision] = useState<string | null>(null);
  const [exitoRevision, setExitoRevision] = useState<string | null>(null);
  const [reenviandoVerif, setReenviandoVerif] = useState(false);
  const [mensajeVerif, setMensajeVerif] = useState<string | null>(null);
  const [enlaceVerifSimulado, setEnlaceVerifSimulado] = useState<string | null>(null);

  const previewPerfil = useMemo(
    () => calcularPerfilInversionista(respuestasPerfil),
    [respuestasPerfil],
  );

  const titularEsperadoFicha = useMemo(() => {
    if (!datos.ficha) return null;
    return obtenerNombreTitularFicha(datos.ficha);
  }, [datos.ficha]);

  const titularCoincideEnVivo = useMemo(() => {
    if (!titularEsperadoFicha || !titularCuentaPago.trim()) return false;
    return coincideTitularCuenta(titularEsperadoFicha, titularCuentaPago);
  }, [titularEsperadoFicha, titularCuentaPago]);

  const pasosResumen = [
    {
      num: 1,
      titulo: "Correo verificado",
      listo: datos.progreso.correoVerificado,
      detalle: datos.progreso.correoVerificado ? datos.usuario.email : "Pendiente de confirmación",
    },
    {
      num: 2,
      titulo: "Ficha de cliente",
      listo: datos.progreso.fichaCompleta && !datos.progreso.fichaVencida,
      detalle: datos.ficha?.vigenteHasta
        ? `Vigente hasta ${formatearFechaCortaRegistro(datos.ficha.vigenteHasta)}`
        : "Por completar",
    },
    {
      num: 3,
      titulo: "Perfil de inversionista",
      listo: datos.progreso.perfilCompleto,
      detalle: datos.perfil ? `Perfil ${datos.perfil.etiqueta.toLowerCase()}` : "Por completar",
    },
    {
      num: 4,
      titulo: "Cuenta de pagos",
      listo: datos.progreso.cuentaPagosCompleta,
      detalle:
        datos.progreso.cuentaPagosCompleta && datos.ficha?.bancoPago && datos.ficha.monedaCuentaPago
          ? `${datos.ficha.bancoPago} · ${datos.ficha.monedaCuentaPago} ${enmascararCuentaRegistro(datos.ficha.numeroCuentaPago)}`
          : "Por completar",
    },
  ];

  async function manejarGuardarFicha(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorFicha(null);
    setExitoFicha(null);
    setGuardandoFicha(true);
    try {
      const respuesta = await fetch("/inversionista/mis-datos/api/ficha", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipoDocumento,
          numeroDocumento,
          nombres,
          apellidos,
          razonSocial: tipoDocumento === "RUC" ? razonSocial : null,
          telefono,
          direccionCompleta,
          distrito: distrito || null,
          ciudad: ciudad || null,
          ocupacion,
          origenFondos,
          origenFondosDetalle: origenFondosDetalle || null,
          esPep,
          pepDetalle: esPep ? pepDetalle : null,
        }),
      });
      const json = (await respuesta.json()) as { datos?: MisDatosRegistroDTO; error?: string };
      if (!respuesta.ok || !json.datos) {
        setErrorFicha(json.error ?? "No se pudo guardar tu ficha de registro.");
        return;
      }
      setDatos(json.datos);
      if (json.datos.ficha && !titularCuentaPago.trim()) {
        setTitularCuentaPago(obtenerNombreTitularFicha(json.datos.ficha) ?? "");
      }
      if (json.datos.ficha && !json.datos.ficha.titularidadConfirmada) {
        setTitularidadConfirmada(false);
      }
      setExitoFicha(
        json.datos.ficha?.vigenteHasta
          ? `Ficha guardada. Vigente hasta el ${formatearFechaCortaRegistro(json.datos.ficha.vigenteHasta)}.`
          : "Ficha de registro guardada correctamente.",
      );
    } catch {
      setErrorFicha("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setGuardandoFicha(false);
    }
  }

  async function manejarGuardarPerfil(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorPerfil(null);
    setExitoPerfil(null);
    setGuardandoPerfil(true);
    try {
      const respuesta = await fetch("/inversionista/mis-datos/api/perfil", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          respuestas: respuestasPerfil,
          esCalificadoDeclarado,
        }),
      });
      const json = (await respuesta.json()) as { datos?: MisDatosRegistroDTO; error?: string };
      if (!respuesta.ok || !json.datos) {
        setErrorPerfil(json.error ?? "No se pudo guardar tu perfil de inversionista.");
        return;
      }
      setDatos(json.datos);
      setExitoPerfil(
        json.datos.perfil
          ? `Perfil guardado: ${json.datos.perfil.etiqueta.toLowerCase()}.`
          : "Perfil guardado correctamente.",
      );
    } catch {
      setErrorPerfil("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setGuardandoPerfil(false);
    }
  }

  async function manejarGuardarCuenta(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorCuenta(null);
    setExitoCuenta(null);
    setGuardandoCuenta(true);
    try {
      const respuesta = await fetch("/inversionista/mis-datos/api/cuenta-pagos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bancoPago,
          tipoCuentaPago,
          monedaCuentaPago,
          numeroCuentaPago,
          cciPago: cciPago.trim() || null,
          titularCuentaPago,
          titularidadConfirmada,
        }),
      });
      const json = (await respuesta.json()) as { datos?: MisDatosRegistroDTO; error?: string };
      if (!respuesta.ok || !json.datos) {
        setErrorCuenta(json.error ?? "No se pudo guardar tu cuenta de pagos.");
        return;
      }
      setDatos(json.datos);
      setExitoCuenta(
        "Cuenta de pagos registrada. Los abonos se realizan únicamente a cuentas a nombre del titular.",
      );
    } catch {
      setErrorCuenta("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setGuardandoCuenta(false);
    }
  }

  async function manejarEnviarRevision() {
    setErrorRevision(null);
    setExitoRevision(null);
    setEnviandoRevision(true);
    try {
      const respuesta = await fetch("/inversionista/mis-datos/api/enviar-revision", {
        method: "POST",
      });
      const json = (await respuesta.json()) as { datos?: MisDatosRegistroDTO; error?: string };
      if (!respuesta.ok || !json.datos) {
        setErrorRevision(json.error ?? "No se pudo enviar tu alta a revisión.");
        return;
      }
      setDatos(json.datos);
      setExitoRevision(
        "Expediente enviado a revisión de cumplimiento. Te avisaremos por correo cuando tu alta quede evaluada.",
      );
    } catch {
      setErrorRevision("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setEnviandoRevision(false);
    }
  }

  async function manejarReenviarVerificacion() {
    setReenviandoVerif(true);
    setMensajeVerif(null);
    setEnlaceVerifSimulado(null);
    try {
      const respuesta = await fetch("/inversionista/mis-datos/api/reenviar-verificacion", {
        method: "POST",
      });
      const json = (await respuesta.json()) as {
        mensaje?: string;
        enlaceVerificacionSimulado?: string | null;
        error?: string;
      };
      if (!respuesta.ok) {
        setMensajeVerif(json.error ?? "No se pudo reenviar el enlace.");
        return;
      }
      setMensajeVerif(
        json.mensaje ?? "Enviamos un nuevo enlace de verificación a tu correo registrado.",
      );
      setEnlaceVerifSimulado(json.enlaceVerificacionSimulado ?? null);
    } catch {
      setMensajeVerif("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setReenviandoVerif(false);
    }
  }

  return (
    <div className="lb-md-stack">
      <section className="lb-md-card lb-md-progress-card" aria-labelledby="lb-md-alta-titulo">
        <div className="lb-md-progress-top">
          <div className="lb-md-card-head">
            <span className="lb-md-eyebrow">
              Alta de cuenta · {datos.progreso.pasosCompletados} de {datos.progreso.totalPasos}{" "}
              pasos completos
            </span>
            <h2 id="lb-md-alta-titulo" className="lb-md-card-title">
              Estado de tu alta
            </h2>
          </div>
          <LbBadge variant={varianteBadgeEstadoAlta(datos.progreso.estadoAlta)}>
            {datos.progreso.etiquetaEstado}
          </LbBadge>
        </div>

        <svg
          viewBox="0 0 560 58"
          role="img"
          aria-label={`Avance de apertura de cuenta: ${datos.progreso.pasosCompletados} de ${datos.progreso.totalPasos} pasos completos`}
          className="lb-md-bridge"
        >
          <path d="M20 42 Q280 -10 540 42" fill="none" stroke="var(--color-line)" strokeWidth="3" />
          {pasosResumen.map((paso, index) => {
            const x = 20 + index * 135;
            const cx = x + 57.5;
            const t = 42 - 52 * (1 - Math.pow((cx - 280) / 260, 2)) * 0.5;
            const activo = !paso.listo && index === pasosResumen.findIndex((item) => !item.listo);
            const fill = paso.listo
              ? "var(--color-action)"
              : activo
                ? "var(--color-accent)"
                : "var(--color-surface-sunken)";
            const cable = paso.listo || activo ? "var(--color-line-strong)" : "var(--color-line)";
            return (
              <g key={paso.num}>
                <line x1={cx} y1={t} x2={cx} y2={42} stroke={cable} strokeWidth="2" />
                <rect x={x} y={42} width="115" height="10" rx="3" fill={fill} />
              </g>
            );
          })}
        </svg>

        <div className="lb-md-steps-grid">
          {pasosResumen.map((paso) => (
            <div
              key={paso.num}
              className={paso.listo ? "lb-md-step-box lb-md-step-box--done" : "lb-md-step-box"}
            >
              <div className="lb-md-step-head">
                <span
                  className={paso.listo ? "lb-md-step-dot lb-md-step-dot--done" : "lb-md-step-dot"}
                  aria-hidden="true"
                >
                  {paso.listo ? "✓" : paso.num}
                </span>
                <strong className="lb-md-step-title">{paso.titulo}</strong>
              </div>
              <span className="lb-md-step-detail">{paso.detalle}</span>
            </div>
          ))}
        </div>

        <nav className="lb-md-jumps" aria-label="Secciones de Mis datos">
          <a href="#seccion-ficha" className="lb-md-jump-link">
            Ficha de cliente
          </a>
          <a href="#seccion-perfil" className="lb-md-jump-link">
            Perfil de inversionista
          </a>
          <a href="#seccion-cuenta" className="lb-md-jump-link">
            Cuenta de pagos
          </a>
          <Link href="/inversionista/identidad" className="lb-md-jump-link">
            Validar identidad
          </Link>
          <a href="#seccion-preferencias" className="lb-md-jump-link">
            Preferencias de correo
          </a>
        </nav>

        {!datos.progreso.correoVerificado ? (
          <LbAlert variant="warning" title="Correo pendiente de verificación">
            <p className="lb-md-inline-p">
              Confirma tu dirección <strong>{datos.usuario.email}</strong> desde el enlace que
              enviamos a tu correo antes de enviar tu alta a revisión.
            </p>
            <div className="lb-md-actions">
              <LbButton
                variant="secondary"
                size="sm"
                onClick={manejarReenviarVerificacion}
                disabled={reenviandoVerif}
              >
                {reenviandoVerif ? "Reenviando..." : "Reenviar enlace de verificación"}
              </LbButton>
            </div>
            {mensajeVerif ? <p className="lb-md-inline-p">{mensajeVerif}</p> : null}
            {enlaceVerifSimulado ? (
              <p className="lb-md-inline-p">
                Modo de desarrollo:{" "}
                <Link href={enlaceVerifSimulado} className="lb-md-link">
                  Confirmar correo de prueba
                </Link>
              </p>
            ) : null}
          </LbAlert>
        ) : null}

        {datos.progreso.fichaVencida ? (
          <LbAlert variant="warning" title="Ficha de registro vencida">
            Tu ficha de cliente venció. Revisa y guarda tus datos para renovar la vigencia por 12
            meses.
          </LbAlert>
        ) : datos.progreso.fichaPorVencer && datos.progreso.diasParaVencimiento !== null ? (
          <LbAlert variant="info" title="Próxima actualización anual">
            Tu ficha de registro vence en {datos.progreso.diasParaVencimiento} días. Puedes
            actualizarla en cualquier momento desde esta pantalla.
          </LbAlert>
        ) : null}

        {datos.ficha?.observacionCumplimiento ? (
          <LbAlert variant="warning" title="Observaciones de cumplimiento">
            {datos.ficha.observacionCumplimiento}
          </LbAlert>
        ) : null}

        {datos.progreso.estadoAlta === "PENDIENTE_VERIFICACION" ? (
          <LbAlert variant="info" title="Expediente en revisión">
            Recibimos tu ficha, perfil y cuenta de pagos. Nuestro equipo de cumplimiento revisará tu
            expediente antes de activar tu condición de partícipe.
          </LbAlert>
        ) : null}

        {datos.progreso.estadoAlta === "APROBADO" ? (
          <LbAlert variant="success" title="Alta aprobada">
            Tu cuenta completó la revisión de cumplimiento.
          </LbAlert>
        ) : null}

        {errorRevision ? (
          <LbAlert variant="danger" title="No se envió el expediente">
            {errorRevision}
          </LbAlert>
        ) : null}

        {exitoRevision ? (
          <LbAlert variant="success" title="Alta enviada a revisión">
            {exitoRevision}
          </LbAlert>
        ) : null}

        {datos.progreso.puedeEnviarRevision ? (
          <div className="lb-md-submit-bar">
            <span className="lb-md-note">
              Tus 4 pasos están completos. Tu ficha de partícipe se creará únicamente cuando
              cumplimiento apruebe tu alta.
            </span>
            <LbButton variant="accent" onClick={manejarEnviarRevision} disabled={enviandoRevision}>
              {enviandoRevision ? "Enviando..." : "Enviar alta a revisión"}
            </LbButton>
          </div>
        ) : null}
      </section>

      <section id="seccion-ficha" className="lb-md-card" aria-labelledby="lb-md-ficha-titulo">
        <div className="lb-md-progress-top">
          <div className="lb-md-card-head">
            <span className="lb-md-eyebrow">Paso 2 · Debida diligencia (PLAFT)</span>
            <h2 id="lb-md-ficha-titulo" className="lb-md-card-title">
              Ficha de registro de cliente
            </h2>
            <p className="lb-md-card-sub">
              Los mismos datos requeridos en la ficha actual, más origen de fondos y condición PEP.
              Se actualiza anualmente.
            </p>
          </div>
          {datos.ficha?.vigenteHasta ? (
            <LbBadge
              variant={
                datos.progreso.fichaVencida
                  ? "danger"
                  : datos.progreso.fichaPorVencer
                    ? "warning"
                    : "success"
              }
            >
              Vigente hasta {formatearFechaCortaRegistro(datos.ficha.vigenteHasta)}
            </LbBadge>
          ) : (
            <LbBadge variant="neutral">Pendiente</LbBadge>
          )}
        </div>

        <form onSubmit={manejarGuardarFicha} className="lb-md-form" noValidate>
          <div className="lb-md-fields-grid">
            <LbField id="ficha-tipo-doc" label="Tipo de documento" required>
              <select
                id="ficha-tipo-doc"
                className="lb-field-control"
                value={tipoDocumento}
                onChange={(evento) => setTipoDocumento(evento.target.value as TipoDocumentoCliente)}
              >
                {OPCIONES_TIPO_DOCUMENTO.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
            </LbField>

            <LbField
              id="ficha-num-doc"
              label="Número de documento"
              placeholder={
                tipoDocumento === "DNI"
                  ? "45128976"
                  : tipoDocumento === "RUC"
                    ? "20512345678"
                    : "001234567"
              }
              hint={
                tipoDocumento === "DNI"
                  ? "8 dígitos numéricos."
                  : tipoDocumento === "RUC"
                    ? "11 dígitos iniciados en 10 o 20."
                    : "8 a 12 caracteres alfanuméricos."
              }
              value={numeroDocumento}
              onChange={(evento) => setNumeroDocumento(evento.target.value)}
              required
            />

            {tipoDocumento === "RUC" ? (
              <LbField
                id="ficha-razon-social"
                label="Razón social"
                placeholder="Inversiones Ejemplo SAC"
                className="lb-md-field-span-2"
                value={razonSocial}
                onChange={(evento) => setRazonSocial(evento.target.value)}
                required
              />
            ) : null}

            <LbField
              id="ficha-nombres"
              label={tipoDocumento === "RUC" ? "Nombres del representante legal" : "Nombres"}
              placeholder="Ana Lucía"
              value={nombres}
              onChange={(evento) => setNombres(evento.target.value)}
              required
            />

            <LbField
              id="ficha-apellidos"
              label={tipoDocumento === "RUC" ? "Apellidos del representante legal" : "Apellidos"}
              placeholder="Torres Medina"
              value={apellidos}
              onChange={(evento) => setApellidos(evento.target.value)}
              required
            />

            <LbField
              id="ficha-telefono"
              type="tel"
              label="Celular de contacto"
              placeholder="+51 987 654 321"
              value={telefono}
              onChange={(evento) => setTelefono(evento.target.value)}
              required
            />

            <LbField
              id="ficha-ocupacion"
              label="Ocupación o actividad principal"
              placeholder="Médica cirujana"
              value={ocupacion}
              onChange={(evento) => setOcupacion(evento.target.value)}
              required
            />

            <LbField
              id="ficha-direccion"
              label="Dirección completa"
              placeholder="Av. Primavera 1250, dpto. 402"
              className="lb-md-field-span-2"
              value={direccionCompleta}
              onChange={(evento) => setDireccionCompleta(evento.target.value)}
              required
            />

            <LbField
              id="ficha-distrito"
              label="Distrito"
              placeholder="Santiago de Surco"
              value={distrito}
              onChange={(evento) => setDistrito(evento.target.value)}
            />

            <LbField
              id="ficha-ciudad"
              label="Ciudad"
              placeholder="Lima"
              value={ciudad}
              onChange={(evento) => setCiudad(evento.target.value)}
            />

            <LbField id="ficha-origen" label="Origen de los fondos" required>
              <select
                id="ficha-origen"
                className="lb-field-control"
                value={origenFondos}
                onChange={(evento) => setOrigenFondos(evento.target.value as OrigenFondos)}
              >
                {OPCIONES_ORIGEN_FONDOS.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
            </LbField>

            <LbField
              id="ficha-pep"
              label="¿Es Persona Expuesta Políticamente (PEP)?"
              hint="Incluye cargo público en los últimos 5 años."
              required
            >
              <select
                id="ficha-pep"
                className="lb-field-control"
                value={esPep ? "SI" : "NO"}
                onChange={(evento) => setEsPep(evento.target.value === "SI")}
              >
                <option value="NO">No</option>
                <option value="SI">Sí</option>
              </select>
            </LbField>

            {origenFondos === "OTRO" ? (
              <LbField
                id="ficha-origen-detalle"
                label="Describe el origen de los fondos"
                placeholder="Detalle breve del origen lícito"
                className="lb-md-field-span-2"
                value={origenFondosDetalle}
                onChange={(evento) => setOrigenFondosDetalle(evento.target.value)}
                required
              />
            ) : null}

            {esPep ? (
              <LbField
                id="ficha-pep-detalle"
                label="Cargo, entidad y periodo PEP"
                placeholder="Cargo desempeñado o vínculo familiar"
                className="lb-md-field-span-2"
                value={pepDetalle}
                onChange={(evento) => setPepDetalle(evento.target.value)}
                required
              />
            ) : null}
          </div>

          {errorFicha ? (
            <LbAlert variant="danger" title="No se guardó la ficha">
              {errorFicha}
            </LbAlert>
          ) : null}
          {exitoFicha ? (
            <LbAlert variant="success" title="Ficha actualizada">
              {exitoFicha}
            </LbAlert>
          ) : null}

          <div className="lb-md-actions">
            <LbButton type="submit" variant="primary" disabled={guardandoFicha}>
              {guardandoFicha ? "Guardando..." : "Guardar ficha de cliente"}
            </LbButton>
          </div>
        </form>
      </section>

      <section id="seccion-perfil" className="lb-md-card" aria-labelledby="lb-md-perfil-titulo">
        <div className="lb-md-progress-top">
          <div className="lb-md-card-head">
            <span className="lb-md-eyebrow">Paso 3 · Evaluación de idoneidad</span>
            <h2 id="lb-md-perfil-titulo" className="lb-md-card-title">
              Tu perfil de inversionista
            </h2>
            <p className="lb-md-card-sub">
              Define qué fondos se alinean con tu experiencia, horizonte y tolerancia a variaciones.
            </p>
          </div>
          {datos.perfil ? (
            <LbBadge variant="info">Perfil {datos.perfil.etiqueta.toLowerCase()}</LbBadge>
          ) : (
            <LbBadge variant="neutral">Pendiente</LbBadge>
          )}
        </div>

        <form onSubmit={manejarGuardarPerfil} className="lb-md-form" noValidate>
          <div className="lb-md-questions">
            {PREGUNTAS_PERFIL_INVERSIONISTA.map((definicion) => (
              <LbField
                key={definicion.campo}
                id={`perfil-${definicion.campo}`}
                label={definicion.pregunta}
                hint={definicion.ayuda}
                required
              >
                <select
                  id={`perfil-${definicion.campo}`}
                  className="lb-field-control"
                  value={respuestasPerfil[definicion.campo]}
                  onChange={(evento) =>
                    setRespuestasPerfil((anterior) => ({
                      ...anterior,
                      [definicion.campo]: evento.target.value,
                    }))
                  }
                >
                  {definicion.opciones.map((opcion) => (
                    <option key={opcion.valor} value={opcion.valor}>
                      {opcion.etiqueta}
                    </option>
                  ))}
                </select>
              </LbField>
            ))}
          </div>

          <label className="lb-md-option">
            <input
              type="checkbox"
              checked={esCalificadoDeclarado}
              onChange={(evento) => setEsCalificadoDeclarado(evento.target.checked)}
              className="lb-md-checkbox"
            />
            <span className="lb-md-option-copy">
              <span className="lb-md-option-title">
                Declaro cumplir condiciones de inversionista profesional o calificado (opcional)
              </span>
              <span className="lb-md-option-desc">
                Esta declaración quedará sujeta a verificación de cumplimiento cuando corresponda.
              </span>
            </span>
          </label>

          <div className="lb-md-perfil-resultado" role="status" aria-live="polite">
            <div className="lb-md-perfil-resultado-head">
              <strong>
                {datos.perfil ? "Resultado guardado" : "Vista previa del resultado"}: perfil{" "}
                {previewPerfil.etiqueta.toLowerCase()}
              </strong>
              <span className="lb-md-perfil-puntaje">Puntaje {previewPerfil.puntaje} de 15</span>
            </div>
            <p className="lb-md-perfil-resultado-text">{previewPerfil.explicacion}</p>
            <span className="lb-md-note">{previewPerfil.plazoReferencial}</span>
          </div>

          {errorPerfil ? (
            <LbAlert variant="danger" title="No se guardó el perfil">
              {errorPerfil}
            </LbAlert>
          ) : null}
          {exitoPerfil ? (
            <LbAlert variant="success" title="Perfil guardado">
              {exitoPerfil}
            </LbAlert>
          ) : null}

          <div className="lb-md-actions">
            <LbButton type="submit" variant="primary" disabled={guardandoPerfil}>
              {guardandoPerfil ? "Guardando..." : "Guardar perfil de inversionista"}
            </LbButton>
          </div>
        </form>
      </section>

      <section
        id="seccion-cuenta"
        className="lb-md-card"
        aria-labelledby="lb-md-cuenta-pago-titulo"
      >
        <div className="lb-md-progress-top">
          <div className="lb-md-card-head">
            <span className="lb-md-eyebrow">Paso 4 · Cuenta bancaria titular</span>
            <h2 id="lb-md-cuenta-pago-titulo" className="lb-md-card-title">
              ¿Dónde te pagamos?
            </h2>
            <p className="lb-md-card-sub">
              Aquí recibirás rendimientos y devolución de capital desde la cuenta bancaria del
              fondo. La cuenta debe estar a tu nombre.
            </p>
          </div>
          {datos.progreso.cuentaPagosCompleta ? (
            <LbBadge variant="success">Registrada</LbBadge>
          ) : (
            <LbBadge variant="neutral">Pendiente</LbBadge>
          )}
        </div>

        {!titularEsperadoFicha ? (
          <LbAlert variant="info" title="Completa primero tu ficha de cliente">
            Guarda tus nombres y apellidos (o razón social para RUC) en la ficha de registro de
            cliente para registrar una cuenta bancaria a nombre del titular.
          </LbAlert>
        ) : null}

        <form onSubmit={manejarGuardarCuenta} className="lb-md-form" noValidate>
          <div className="lb-md-fields-grid">
            <LbField id="pago-banco" label="Banco" required>
              <select
                id="pago-banco"
                className="lb-field-control"
                value={bancoPago}
                onChange={(evento) => setBancoPago(evento.target.value)}
              >
                {BANCOS_PERU.map((banco) => (
                  <option key={banco} value={banco}>
                    {banco}
                  </option>
                ))}
              </select>
            </LbField>

            <LbField id="pago-tipo" label="Tipo de cuenta" required>
              <select
                id="pago-tipo"
                className="lb-field-control"
                value={tipoCuentaPago}
                onChange={(evento) => setTipoCuentaPago(evento.target.value as TipoCuentaBancaria)}
              >
                {OPCIONES_TIPO_CUENTA.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
            </LbField>

            <LbField id="pago-moneda" label="Moneda" required>
              <select
                id="pago-moneda"
                className="lb-field-control"
                value={monedaCuentaPago}
                onChange={(evento) => setMonedaCuentaPago(evento.target.value as MonedaCuenta)}
              >
                {OPCIONES_MONEDA_CUENTA.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
            </LbField>

            <LbField
              id="pago-numero"
              label="Número de cuenta"
              placeholder="193-45872311-1-09"
              hint="Entre 10 y 20 dígitos."
              value={numeroCuentaPago}
              onChange={(evento) => setNumeroCuentaPago(evento.target.value)}
              required
            />

            <LbField
              id="pago-cci"
              label="CCI (opcional)"
              placeholder="002-193-145872311109-12"
              hint="20 dígitos para transferencias interbancarias."
              value={cciPago}
              onChange={(evento) => setCciPago(evento.target.value)}
            />

            <LbField
              id="pago-titular"
              label="Titular de la cuenta"
              placeholder={titularEsperadoFicha ?? "Nombre completo del titular"}
              hint={
                titularEsperadoFicha
                  ? `Debe coincidir con el titular de la ficha: ${titularEsperadoFicha}.`
                  : "Guarda primero tu ficha de cliente."
              }
              value={titularCuentaPago}
              onChange={(evento) => setTitularCuentaPago(evento.target.value)}
              required
            />
          </div>

          <label className="lb-md-option">
            <input
              type="checkbox"
              checked={titularidadConfirmada}
              onChange={(evento) => setTitularidadConfirmada(evento.target.checked)}
              className="lb-md-checkbox"
            />
            <span className="lb-md-option-copy">
              <span className="lb-md-option-title">
                Declaro que esta cuenta bancaria está a mi nombre
              </span>
              <span className="lb-md-option-desc">
                Lockbridge no realiza abonos a cuentas de terceros. La plataforma no recibe ni
                custodia fondos.
              </span>
            </span>
          </label>

          {titularEsperadoFicha && titularCuentaPago.trim() ? (
            <LbAlert
              variant={titularCoincideEnVivo ? "success" : "warning"}
              title={
                titularCoincideEnVivo
                  ? "Titular coincidente con tu ficha"
                  : "El titular no coincide con tu ficha"
              }
            >
              {titularCoincideEnVivo
                ? `La cuenta se registrará a nombre de ${titularEsperadoFicha}.`
                : `Ingresa exactamente el nombre registrado en tu ficha (${titularEsperadoFicha}).`}
            </LbAlert>
          ) : null}

          {errorCuenta ? (
            <LbAlert variant="danger" title="No se guardó la cuenta de pagos">
              {errorCuenta}
            </LbAlert>
          ) : null}
          {exitoCuenta ? (
            <LbAlert variant="success" title="Cuenta de pagos guardada">
              {exitoCuenta}
            </LbAlert>
          ) : null}

          <div className="lb-md-actions">
            <LbButton
              type="submit"
              variant="primary"
              disabled={guardandoCuenta || !titularEsperadoFicha}
            >
              {guardandoCuenta ? "Guardando..." : "Guardar cuenta de pagos"}
            </LbButton>
          </div>
        </form>
      </section>
    </div>
  );
}
