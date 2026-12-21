import { escaparHtml } from "../../lib/correo/formato";
import { obtenerLogoCorreoDataUri, obtenerPaletaCorreo } from "../../lib/correo/paleta";
import { formatearFechaLargaRegistro } from "../../lib/registro";

export interface CorreoVerificacionRenderizado {
  asunto: string;
  html: string;
  texto: string;
}

export function renderizarCorreoVerificacion(entrada: {
  nombre: string;
  enlaceVerificacion: string;
  expiraEn: Date;
  usarLogoDataUri?: boolean;
}): CorreoVerificacionRenderizado {
  const paleta = obtenerPaletaCorreo();
  const nombreSeguro = escaparHtml(entrada.nombre);
  const enlaceSeguro = escaparHtml(entrada.enlaceVerificacion);
  const fechaExpiracion = formatearFechaLargaRegistro(entrada.expiraEn);
  const asunto = "Confirma tu correo electrónico · Lockbridge Capital";

  const logoHtml = entrada.usarLogoDataUri
    ? `<img src="${obtenerLogoCorreoDataUri()}" alt="Lockbridge Capital" width="126" height="32" style="display:block;border:0;outline:none;text-decoration:none;">`
    : `<span style="font-family:${paleta.fontSans};font-size:16px;font-weight:700;letter-spacing:0.08em;color:${paleta.inkInverse};">LOCKBRIDGE CAPITAL</span>`;

  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><title>${escaparHtml(asunto)}</title></head>
<body style="margin:0;padding:0;background:${paleta.bg};font-family:${paleta.fontSans};color:${paleta.ink};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${paleta.bg};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:${paleta.surface};border:1px solid ${paleta.line};border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:${paleta.navy};padding:22px 28px;border-bottom:4px solid ${paleta.gold};">
              ${logoHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${paleta.inkMuted};">Apertura de cuenta</p>
              <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:600;color:${paleta.ink};">Confirma tu correo electrónico</h1>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${paleta.ink2};">Hola, ${nombreSeguro}.</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${paleta.ink2};">Recibimos la solicitud de creación de tu cuenta en la plataforma de Lockbridge Capital. Para confirmar que este correo te pertenece y continuar con tu ficha de registro de cliente, tu perfil de inversionista y tu cuenta de pagos, abre el siguiente enlace:</p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
                <tr>
                  <td style="border-radius:10px;background:${paleta.action};">
                    <a href="${enlaceSeguro}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:${paleta.onAction};text-decoration:none;border-radius:10px;">Confirmar correo electrónico</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${paleta.inkMuted};">Este enlace es de un solo uso y vence el ${escaparHtml(fechaExpiracion)} (24 horas desde su emisión).</p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:${paleta.inkMuted};">Si no solicitaste crear una cuenta, puedes ignorar este mensaje. Nadie podrá avanzar con el alta sin confirmar este correo.</p>
            </td>
          </tr>
          <tr>
            <td style="background:${paleta.surfaceSunken};padding:18px 28px;border-top:1px solid ${paleta.line};font-size:12px;line-height:1.5;color:${paleta.inkMuted};">
              Lockbridge Capital SAC · Plataforma de fondos de inversión. Este es un aviso automático de seguridad de cuenta.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const texto = [
    `Hola, ${entrada.nombre}.`,
    "",
    "Recibimos la solicitud de creación de tu cuenta en la plataforma de Lockbridge Capital.",
    "Confirma tu correo electrónico en el siguiente enlace de un solo uso (vence en 24 horas):",
    entrada.enlaceVerificacion,
    "",
    `Fecha referencial de vigencia: ${fechaExpiracion}.`,
    "Si no solicitaste crear una cuenta, puedes ignorar este mensaje.",
    "",
    "Lockbridge Capital SAC",
  ].join("\n");

  return { asunto, html, texto };
}
