import { NextResponse } from "next/server";
import {
  HEADER_WEBHOOK_FIRMA,
  HEADER_WEBHOOK_TIMESTAMP,
  leerCuerpoConLimite,
  MAX_TAMANO_WEBHOOK_BANCO_BYTES,
  validarPayloadWebhookBanco,
  verificarFirmaWebhookBanco,
} from "../../../../integrations/banco";
import {
  obtenerIpSolicitud,
  repositorioApiBancaria,
  servicioConfirmacionBanco,
} from "../../../../server/abonos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responderMetodoNoPermitido(): NextResponse {
  return NextResponse.json(
    { error: "Método no permitido." },
    {
      status: 405,
      headers: {
        Allow: "POST",
        "Cache-Control": "no-store",
      },
    },
  );
}

function resolverUrlBase(request: Request): string {
  const envUrl = process.env.BETTER_AUTH_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }
  return new URL(request.url).origin;
}

/**
 * Webhook de confirmaciones de la API bancaria.
 *
 * Seguridad:
 * - Solo acepta `POST` (otros métodos responden `405`).
 * - Sin `BANCO_WEBHOOK_SECRET`, responde `503` y no procesa nada.
 * - Limita el cuerpo a 64 KB (`413`).
 * - Verifica firma HMAC-SHA256 sobre `${timestamp}.${rawBody}` usando `crypto.timingSafeEqual`
 *   con ventana anti-replay de ±5 minutos (`X-Banco-Timestamp` y `X-Banco-Firma`).
 * - Responde `401` sin detalles ante firma o timestamp inválido o vencido.
 * - Idempotente por `eventoId`; nunca crea pagos ni modifica montos.
 */
export async function POST(request: Request) {
  const secreto = process.env.BANCO_WEBHOOK_SECRET?.trim();
  if (!secreto) {
    return NextResponse.json(
      { error: "Webhook bancario no configurado." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const lectura = await leerCuerpoConLimite(request, MAX_TAMANO_WEBHOOK_BANCO_BYTES);
  if (!lectura.ok) {
    return NextResponse.json(
      { error: lectura.error },
      { status: lectura.statusHttp, headers: { "Cache-Control": "no-store" } },
    );
  }

  const verificacion = verificarFirmaWebhookBanco({
    secret: secreto,
    timestampHeader: request.headers.get(HEADER_WEBHOOK_TIMESTAMP),
    signatureHeader: request.headers.get(HEADER_WEBHOOK_FIRMA),
    rawBody: lectura.rawBody,
  });

  const ipAddress = obtenerIpSolicitud(request);

  if (!verificacion.ok) {
    await repositorioApiBancaria
      .registrarAuditoria({
        actorId: null,
        actorEmail: "banco@webhook",
        action: "WEBHOOK_BANCO_RECHAZADO",
        entityType: "webhook_banco",
        entityId: null,
        metadata: {
          motivo: "firma_o_timestamp_invalido",
        },
        ipAddress,
      })
      .catch(() => undefined);

    return NextResponse.json(
      { error: "No autorizado." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(lectura.rawBody);
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la solicitud debe ser JSON válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const validacion = validarPayloadWebhookBanco(parsedJson);
  if (!validacion.ok) {
    return NextResponse.json(
      { error: validacion.error },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const resultado = await servicioConfirmacionBanco.procesarWebhook({
      payload: validacion.payload,
      ipAddress,
      urlBase: resolverUrlBase(request),
    });

    return NextResponse.json(resultado.body, {
      status: resultado.statusHttp,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(
      "[WebhookBanco] Error inesperado al procesar confirmación:",
      error instanceof Error ? error.message : "error_desconocido",
    );
    return NextResponse.json(
      { error: "No se pudo procesar la confirmación bancaria." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function GET() {
  return responderMetodoNoPermitido();
}

export async function PUT() {
  return responderMetodoNoPermitido();
}

export async function PATCH() {
  return responderMetodoNoPermitido();
}

export async function DELETE() {
  return responderMetodoNoPermitido();
}

export async function HEAD() {
  return responderMetodoNoPermitido();
}

export async function OPTIONS() {
  return responderMetodoNoPermitido();
}
