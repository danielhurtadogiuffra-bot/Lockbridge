import { obtenerDefinicionPlantilla } from "./catalogo";
import { escaparHtml, normalizarUrlBase } from "./formato";
import { obtenerLogoCorreoDataUri, obtenerPaletaCorreo, type PaletaCorreo } from "./paleta";
import type { CorreoRenderizado, MapaDatosPlantilla, PlantillaCorreoCodigo } from "./types";

export interface OpcionesRenderCorreo {
  urlBase: string;
  usarLogoDataUri?: boolean;
}

interface ContenidoBaseCorreo {
  asunto: string;
  saludo: string;
  titulo: string;
  parrafos: string[];
  bloqueDestacado?: Array<{ etiqueta: string; valor: string }>;
  etiquetaBoton: string;
  urlBoton: string;
  incluirNotaRentabilidad?: boolean;
  esInvitacionCuenta?: boolean;
}

function resolverUrlPortal(urlBase: string, ruta?: string): string {
  const base = normalizarUrlBase(urlBase);
  if (!ruta) {
    return `${base}/inversionista`;
  }
  if (ruta.startsWith("https://") || ruta.startsWith("http://")) {
    return ruta;
  }
  const pathLimpio = ruta.startsWith("/") ? ruta : `/${ruta}`;
  return `${base}${pathLimpio}`;
}

function construirContenido<K extends PlantillaCorreoCodigo>(
  plantilla: K,
  datos: MapaDatosPlantilla[K],
  urlBase: string,
): ContenidoBaseCorreo {
  const def = obtenerDefinicionPlantilla(plantilla);

  switch (plantilla) {
    case "ONE_SHEET_MENSUAL": {
      const d = datos as MapaDatosPlantilla["ONE_SHEET_MENSUAL"];
      const detalles: Array<{ etiqueta: string; valor: string }> = [];
      if (d.valorInversionTexto) {
        detalles.push({
          etiqueta: "Valor de tu inversión",
          valor: d.variacionTexto
            ? `${d.valorInversionTexto} (${d.variacionTexto})`
            : d.valorInversionTexto,
        });
      }
      if (d.proximoAbonoFecha) {
        detalles.push({ etiqueta: "Tu próximo abono", valor: d.proximoAbonoFecha });
      }
      return {
        asunto: `Tu One Sheet de ${d.mesLabel} ya está disponible · ${d.fondoNombre}`,
        saludo: `Hola, ${d.nombre}`,
        titulo: `Así va tu inversión en ${d.fondoNombre}`,
        parrafos: [
          `Ya puedes revisar el One Sheet correspondiente a ${d.mesLabel} desde tu portal.`,
          d.resumenMes,
        ],
        bloqueDestacado: detalles.length > 0 ? detalles : undefined,
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
        incluirNotaRentabilidad: true,
      };
    }

    case "AVISO_PROXIMO_ABONO": {
      const d = datos as MapaDatosPlantilla["AVISO_PROXIMO_ABONO"];
      const detalles: Array<{ etiqueta: string; valor: string }> = [
        { etiqueta: "Fondo", valor: d.fondoNombre },
        { etiqueta: "Fecha programada", valor: d.fechaProgramada },
        { etiqueta: "Concepto", valor: d.tipoAbonoLabel },
      ];
      if (d.montoTexto) {
        detalles.push({ etiqueta: "Monto estimado", valor: d.montoTexto });
      }
      if (d.cuentaEnmascarada) {
        detalles.push({ etiqueta: "Cuenta de destino", valor: d.cuentaEnmascarada });
      }
      return {
        asunto: `Abono programado: ${d.montoTexto ? `${d.montoTexto} ` : ""}${d.fechaProgramada} · ${d.fondoNombre}`,
        saludo: `Hola, ${d.nombre}`,
        titulo: `Tienes un abono programado en ${d.fondoNombre}`,
        parrafos: [
          `En 3 días se ejecutará el abono correspondiente a ${d.fondoNombre} mediante la cuenta bancaria del fondo.`,
          "Puedes verificar el detalle completo de tu cronograma en el portal.",
        ],
        bloqueDestacado: detalles,
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
      };
    }

    case "CONFIRMACION_ABONO": {
      const d = datos as MapaDatosPlantilla["CONFIRMACION_ABONO"];
      const detalles: Array<{ etiqueta: string; valor: string }> = [
        { etiqueta: "Fondo", valor: d.fondoNombre },
        { etiqueta: "Fecha de abono", valor: d.fechaPagada },
        { etiqueta: "Concepto", valor: d.tipoAbonoLabel },
      ];
      if (d.montoTexto) {
        detalles.push({ etiqueta: "Monto registrado", valor: d.montoTexto });
      }
      return {
        asunto: `Confirmación de abono · ${d.fondoNombre} (${d.fechaPagada})`,
        saludo: `Hola, ${d.nombre}`,
        titulo: `Se registró un abono en ${d.fondoNombre}`,
        parrafos: [
          "El abono fue realizado desde la cuenta bancaria del fondo hacia tu cuenta registrada.",
          "Ingresa al portal para consultar el detalle y la constancia correspondiente.",
        ],
        bloqueDestacado: detalles,
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
      };
    }

    case "INVITACION_ENTRAR": {
      const d = datos as MapaDatosPlantilla["INVITACION_ENTRAR"];
      const detalles: Array<{ etiqueta: string; valor: string }> = [];
      if (d.variacionTexto) {
        detalles.push({ etiqueta: "Evolución acumulada", valor: d.variacionTexto });
      }
      return {
        asunto: "Tu cartera tiene información actualizada en Lockbridge",
        saludo: `Hola, ${d.nombre}`,
        titulo: "Hace un tiempo que no revisas tu cartera",
        parrafos: [
          `Han transcurrido ${d.diasSinIngresar} días desde tu último ingreso al portal del inversionista.`,
          d.resumenCartera ??
            "Puedes ingresar en cualquier momento para revisar tus reportes mensuales, documentos y próximos abonos.",
        ],
        bloqueDestacado: detalles.length > 0 ? detalles : undefined,
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
        incluirNotaRentabilidad: Boolean(d.variacionTexto),
      };
    }

    case "HECHO_RELEVANTE": {
      const d = datos as MapaDatosPlantilla["HECHO_RELEVANTE"];
      return {
        asunto: `Hecho relevante · ${d.fondoNombre}: ${d.tituloHecho}`,
        saludo: `Hola, ${d.nombre}`,
        titulo: d.tituloHecho,
        parrafos: [
          `Publicamos una comunicación relevante correspondiente a ${d.fondoNombre} con fecha ${d.fechaPublicacion}.`,
          d.resumen,
          "El documento oficial y el seguimiento del equipo están disponibles en tu portal.",
        ],
        bloqueDestacado: [
          { etiqueta: "Fondo", valor: d.fondoNombre },
          { etiqueta: "Fecha de publicación", valor: d.fechaPublicacion },
        ],
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
      };
    }

    case "SESION_SEGUIMIENTO": {
      const d = datos as MapaDatosPlantilla["SESION_SEGUIMIENTO"];
      return {
        asunto: `Invitación a sesión de seguimiento · ${d.fondoNombre}`,
        saludo: `Hola, ${d.nombre}`,
        titulo: `Sesión de seguimiento de ${d.fondoNombre}`,
        parrafos: [
          "Te invitamos a la próxima sesión de seguimiento del fondo, donde el equipo revisará el avance de las operaciones y responderá consultas.",
          `Agenda prevista: ${d.agendaResumen}`,
        ],
        bloqueDestacado: [
          { etiqueta: "Fecha y hora", valor: d.fechaHoraTexto },
          { etiqueta: "Modalidad", valor: d.modalidad },
        ],
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
      };
    }

    case "ACTUALIZAR_DATOS": {
      const d = datos as MapaDatosPlantilla["ACTUALIZAR_DATOS"];
      return {
        asunto: `Actualización anual de datos · vencimiento ${d.fechaVencimiento}`,
        saludo: `Hola, ${d.nombre}`,
        titulo: "Tu ficha de partícipe vence en 30 días",
        parrafos: [
          `Por normativa de prevención de lavado de activos y financiamiento del terrorismo (PLAFT), solicitamos revisar y actualizar tu ficha de datos al menos una vez al año.`,
          "Ingresa a Mis datos en el portal para confirmar tu información vigente antes de la fecha de vencimiento.",
        ],
        bloqueDestacado: [{ etiqueta: "Fecha de vencimiento", valor: d.fechaVencimiento }],
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.rutaPortal ?? def.rutaDestino),
      };
    }

    case "INVITACION_USUARIO": {
      const d = datos as MapaDatosPlantilla["INVITACION_USUARIO"];
      return {
        asunto: "Invitación para activar tu cuenta en Lockbridge",
        saludo: `Hola, ${d.nombre}`,
        titulo: "Activa tu acceso a la plataforma Lockbridge",
        parrafos: [
          `Se generó una invitación de un solo uso para que actives tu cuenta con perfil ${d.rolLabel}.`,
          "Por seguridad, este enlace vence en 72 horas. Si no esperabas esta invitación, ignora este mensaje o comunícate con nuestro equipo.",
        ],
        bloqueDestacado: [
          { etiqueta: "Perfil asignado", valor: d.rolLabel },
          { etiqueta: "Vigencia del enlace", valor: d.expiraEnTexto },
        ],
        etiquetaBoton: def.etiquetaBoton,
        urlBoton: resolverUrlPortal(urlBase, d.enlaceActivacion),
        esInvitacionCuenta: true,
      };
    }
  }
}

function renderizarBloqueDestacado(
  items: Array<{ etiqueta: string; valor: string }>,
  paleta: PaletaCorreo,
): string {
  const filas = items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding: 8px 0; ${idx > 0 ? `border-top: 1px solid ${paleta.line}; ` : ""}font-size: 13px; color: ${paleta.inkMuted}; width: 42%; vertical-align: top;">${escaparHtml(item.etiqueta)}</td>
        <td style="padding: 8px 0; ${idx > 0 ? `border-top: 1px solid ${paleta.line}; ` : ""}font-size: 14px; font-weight: 600; color: ${paleta.ink}; vertical-align: top;">${escaparHtml(item.valor)}</td>
      </tr>`,
    )
    .join("");

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 18px 0 22px; background-color: ${paleta.bg}; border: 1px solid ${paleta.line}; border-radius: 10px;">
      <tr>
        <td style="padding: 12px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${filas}
          </table>
        </td>
      </tr>
    </table>`;
}

export function renderizarCorreo<K extends PlantillaCorreoCodigo>(
  plantilla: K,
  datos: MapaDatosPlantilla[K],
  opciones: OpcionesRenderCorreo,
): CorreoRenderizado {
  const urlBase = normalizarUrlBase(opciones.urlBase);
  const paleta = obtenerPaletaCorreo();
  const logoSrc = opciones.usarLogoDataUri
    ? obtenerLogoCorreoDataUri()
    : `${urlBase}/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg`;
  const contenido = construirContenido(plantilla, datos, urlBase);
  const urlPreferencias = `${urlBase}/inversionista/mis-datos`;

  const parrafosHtml = contenido.parrafos
    .map(
      (p) =>
        `<p style="margin: 0 0 14px; font-size: 15px; line-height: 1.55; color: ${paleta.ink2};">${escaparHtml(p)}</p>`,
    )
    .join("\n            ");

  const bloqueHtml = contenido.bloqueDestacado
    ? renderizarBloqueDestacado(contenido.bloqueDestacado, paleta)
    : "";

  const notaRentabilidadHtml = contenido.incluirNotaRentabilidad
    ? `<p style="margin: 18px 0 0; padding: 10px 12px; background-color: ${paleta.gold10}; border: 1px solid ${paleta.gold30}; border-radius: 8px; font-size: 12px; line-height: 1.5; color: ${paleta.ink2};">Las rentabilidades pasadas no garantizan resultados futuros. Los montos mostrados se presentan en la moneda indicada y corresponden al último corte registrado.</p>`
    : "";

  const enlaceGestionTexto = contenido.esInvitacionCuenta
    ? "Este es un correo obligatorio de activación de cuenta enviado por administración."
    : `<a href="${escaparHtml(urlPreferencias)}" style="color: ${paleta.gold}; text-decoration: underline;">Gestiona qué correos recibes</a> en la sección Mis datos de tu portal.`;

  const html = `<!DOCTYPE html>
<html lang="es-PE">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escaparHtml(contenido.asunto)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${paleta.bg}; font-family: ${paleta.fontSans}; color: ${paleta.ink};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: ${paleta.bg}; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: ${paleta.surface}; border: 1px solid ${paleta.line}; border-radius: 14px; overflow: hidden;">
          <tr>
            <td style="background-color: ${paleta.navy}; padding: 20px 24px; border-bottom: 4px solid ${paleta.gold};">
              <img src="${escaparHtml(logoSrc)}" alt="Lockbridge Capital" height="28" style="display: block; height: 28px; width: auto; border: 0;" />
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 24px 24px;">
              <p style="margin: 0 0 8px; font-size: 12px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: ${paleta.inkMuted};">Lockbridge Capital</p>
              <h1 style="margin: 0 0 12px; font-size: 20px; line-height: 1.35; font-weight: 600; color: ${paleta.ink};">${escaparHtml(contenido.titulo)}</h1>
              <p style="margin: 0 0 14px; font-size: 15px; line-height: 1.55; color: ${paleta.ink};">${escaparHtml(contenido.saludo)},</p>
              ${parrafosHtml}
              ${bloqueHtml}
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0 6px;">
                <tr>
                  <td align="center" style="border-radius: 10px; background-color: ${paleta.action};">
                    <a href="${escaparHtml(contenido.urlBoton)}" style="display: inline-block; padding: 12px 22px; font-size: 14px; font-weight: 600; color: ${paleta.onAction}; text-decoration: none; border-radius: 10px;">${escaparHtml(contenido.etiquetaBoton)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin: 10px 0 0; font-size: 12px; line-height: 1.5; color: ${paleta.inkMuted}; word-break: break-all;">Si el botón no abre, copia este enlace en tu navegador: ${escaparHtml(contenido.urlBoton)}</p>
              ${notaRentabilidadHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color: ${paleta.navy}; padding: 20px 24px; color: ${paleta.inkInverse2}; font-size: 12px; line-height: 1.55;">
              <p style="margin: 0 0 8px; color: ${paleta.inkInverse}; font-weight: 600;">Lockbridge Capital SAC</p>
              <p style="margin: 0 0 8px;">${enlaceGestionTexto}</p>
              <p style="margin: 0; color: ${paleta.inkInverse2};">Esta plataforma no recibe ni custodia dinero. Todos los aportes y abonos se efectúan exclusivamente mediante las cuentas bancarias de cada fondo.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const lineasTexto: string[] = [
    contenido.titulo,
    "",
    `${contenido.saludo},`,
    "",
    ...contenido.parrafos,
  ];
  if (contenido.bloqueDestacado && contenido.bloqueDestacado.length > 0) {
    lineasTexto.push("");
    for (const item of contenido.bloqueDestacado) {
      lineasTexto.push(`- ${item.etiqueta}: ${item.valor}`);
    }
  }
  lineasTexto.push("", `${contenido.etiquetaBoton}: ${contenido.urlBoton}`);
  if (contenido.incluirNotaRentabilidad) {
    lineasTexto.push("", "Las rentabilidades pasadas no garantizan resultados futuros.");
  }
  lineasTexto.push(
    "",
    "---",
    "Lockbridge Capital SAC",
    contenido.esInvitacionCuenta
      ? "Correo obligatorio de activación de cuenta."
      : `Gestiona qué correos recibes: ${urlPreferencias}`,
    "Esta plataforma no recibe ni custodia dinero. Aportes y abonos van únicamente por las cuentas bancarias de cada fondo.",
  );

  return {
    asunto: contenido.asunto,
    html,
    texto: lineasTexto.join("\n"),
  };
}
