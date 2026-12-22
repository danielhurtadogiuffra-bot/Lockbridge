import { afterEach, describe, expect, it } from "vitest";
import {
  GET as webhookGet,
  POST as webhookPost,
  PUT as webhookPut,
  DELETE as webhookDelete,
} from "../../src/app/api/banco/webhook/route";
import {
  calcularFirmaWebhookBanco,
  HEADER_WEBHOOK_FIRMA,
  HEADER_WEBHOOK_TIMESTAMP,
  leerCuerpoConLimite,
  MAX_TAMANO_WEBHOOK_BANCO_BYTES,
  validarPayloadWebhookBanco,
  VENTANA_ANTI_REPLAY_SEGUNDOS,
  verificarFirmaWebhookBanco,
} from "../../src/integrations/banco";

const SECRETO_PRUEBA = "secreto-hmac-ficticio-para-pruebas-unitarias-123456";

describe("webhook bancario: firma, anti-replay, límite y validación", () => {
  const secretoOriginal = process.env.BANCO_WEBHOOK_SECRET;

  afterEach(() => {
    if (secretoOriginal === undefined) {
      delete process.env.BANCO_WEBHOOK_SECRET;
    } else {
      process.env.BANCO_WEBHOOK_SECRET = secretoOriginal;
    }
  });

  it("verifica HMAC-SHA256 sobre timestamp.rawBody y aplica ventana anti-replay de 5 minutos", () => {
    const ahoraMs = Date.UTC(2026, 11, 22, 12, 0, 0);
    const ts = String(Math.floor(ahoraMs / 1000));
    const rawBody = JSON.stringify({ eventoId: "evt-1", corridaId: "cor-1" });
    const firma = calcularFirmaWebhookBanco(SECRETO_PRUEBA, ts, rawBody);

    expect(
      verificarFirmaWebhookBanco({
        secret: "",
        timestampHeader: ts,
        signatureHeader: firma,
        rawBody,
        ahoraMs,
      }),
    ).toEqual({ ok: false, motivo: "SECRETO_NO_CONFIGURADO" });

    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: ts,
        signatureHeader: firma,
        rawBody,
        ahoraMs,
      }),
    ).toEqual({ ok: true, timestampSegundos: Number(ts) });

    // Acepta prefijo sha256=
    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: ts,
        signatureHeader: `sha256=${firma}`,
        rawBody,
        ahoraMs,
      }).ok,
    ).toBe(true);

    // Firma alterada o cuerpo alterado
    const firmaAlterada = `${firma.slice(0, -1)}${firma.endsWith("0") ? "1" : "0"}`;
    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: ts,
        signatureHeader: firmaAlterada,
        rawBody,
        ahoraMs,
      }),
    ).toEqual({ ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" });

    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: ts,
        signatureHeader: firma,
        rawBody: `${rawBody} `,
        ahoraMs,
      }).ok,
    ).toBe(false);

    // Borde exacto de la ventana (±300 s aceptado, ±301 s rechazado)
    const tsBordePasado = String(Number(ts) - VENTANA_ANTI_REPLAY_SEGUNDOS);
    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: tsBordePasado,
        signatureHeader: calcularFirmaWebhookBanco(SECRETO_PRUEBA, tsBordePasado, rawBody),
        rawBody,
        ahoraMs,
      }).ok,
    ).toBe(true);

    const tsVencido = String(Number(ts) - VENTANA_ANTI_REPLAY_SEGUNDOS - 1);
    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: tsVencido,
        signatureHeader: calcularFirmaWebhookBanco(SECRETO_PRUEBA, tsVencido, rawBody),
        rawBody,
        ahoraMs,
      }),
    ).toEqual({ ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" });

    const tsFuturoInvalido = String(Number(ts) + VENTANA_ANTI_REPLAY_SEGUNDOS + 1);
    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: tsFuturoInvalido,
        signatureHeader: calcularFirmaWebhookBanco(SECRETO_PRUEBA, tsFuturoInvalido, rawBody),
        rawBody,
        ahoraMs,
      }).ok,
    ).toBe(false);

    // Timestamp no numérico
    expect(
      verificarFirmaWebhookBanco({
        secret: SECRETO_PRUEBA,
        timestampHeader: "2026-12-22T12:00:00Z",
        signatureHeader: firma,
        rawBody,
        ahoraMs,
      }).ok,
    ).toBe(false);
  });

  it("aplica límite estricto de 64 KB incluso sin header Content-Length", async () => {
    const okReq = new Request("http://localhost:3000/api/banco/webhook", {
      method: "POST",
      body: "a".repeat(MAX_TAMANO_WEBHOOK_BANCO_BYTES),
    });
    const okRes = await leerCuerpoConLimite(okReq);
    expect(okRes.ok).toBe(true);

    const excesoReq = new Request("http://localhost:3000/api/banco/webhook", {
      method: "POST",
      body: "a".repeat(MAX_TAMANO_WEBHOOK_BANCO_BYTES + 1),
    });
    const excesoRes = await leerCuerpoConLimite(excesoReq);
    expect(excesoRes.ok).toBe(false);
    if (!excesoRes.ok) {
      expect(excesoRes.statusHttp).toBe(413);
    }
  });

  it("valida payloads estrictamente y rechaza montos numéricos flotantes", () => {
    const valido = validarPayloadWebhookBanco({
      eventoId: "evt-001",
      corridaId: "cor-001",
      itemId: "itm-001",
      estado: "PAGADO",
      moneda: "PEN",
      monto: "1710.50",
      fechaPagada: "2026-12-31",
      referenciaBanco: "OP-102030",
      proveedor: "simulado",
    });
    expect(valido.ok).toBe(true);
    if (valido.ok) {
      expect(valido.payload.montoNeto?.toFixed(2)).toBe("1710.50");
      expect(valido.payload.moneda).toBe("PEN");
    }

    expect(
      validarPayloadWebhookBanco({
        eventoId: "evt-002",
        corridaId: "cor-001",
        abonoId: "abn-001",
        estado: "RECHAZADO",
        motivoRechazo: "Cuenta cerrada",
      }).ok,
    ).toBe(true);

    // Rechaza monto en float/number
    expect(
      validarPayloadWebhookBanco({
        eventoId: "evt-003",
        corridaId: "cor-001",
        itemId: "itm-001",
        estado: "PAGADO",
        monto: 1710.5,
      }).ok,
    ).toBe(false);

    // Rechaza falta de itemId y abonoId
    expect(
      validarPayloadWebhookBanco({
        eventoId: "evt-004",
        corridaId: "cor-001",
        estado: "PAGADO",
      }).ok,
    ).toBe(false);

    // Rechaza fecha calendario inválida
    expect(
      validarPayloadWebhookBanco({
        eventoId: "evt-005",
        corridaId: "cor-001",
        itemId: "itm-001",
        estado: "PAGADO",
        fechaPagada: "2026-02-31",
      }).ok,
    ).toBe(false);
  });

  it("route handler responde 405 en otros métodos, 503 sin secreto, 413 > 64KB, 401 sin detalles y 400 JSON inválido", async () => {
    for (const handler of [webhookGet, webhookPut, webhookDelete]) {
      const res = await handler();
      expect(res.status).toBe(405);
      expect(res.headers.get("Allow")).toBe("POST");
    }

    // 503 sin secreto
    delete process.env.BANCO_WEBHOOK_SECRET;
    const res503 = await webhookPost(
      new Request("http://localhost:3000/api/banco/webhook", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res503.status).toBe(503);

    process.env.BANCO_WEBHOOK_SECRET = SECRETO_PRUEBA;

    // 413 exceso de tamaño
    const res413 = await webhookPost(
      new Request("http://localhost:3000/api/banco/webhook", {
        method: "POST",
        body: "x".repeat(MAX_TAMANO_WEBHOOK_BANCO_BYTES + 10),
      }),
    );
    expect(res413.status).toBe(413);

    // 401 firma inválida sin detalles
    const ts = String(Math.floor(Date.now() / 1000));
    const res401 = await webhookPost(
      new Request("http://localhost:3000/api/banco/webhook", {
        method: "POST",
        headers: {
          [HEADER_WEBHOOK_TIMESTAMP]: ts,
          [HEADER_WEBHOOK_FIRMA]: "0".repeat(64),
        },
        body: JSON.stringify({ eventoId: "evt-invalido" }),
      }),
    );
    expect(res401.status).toBe(401);
    const body401 = (await res401.json()) as Record<string, unknown>;
    expect(body401).toEqual({ error: "No autorizado." });

    // 400 JSON inválido con firma válida
    const cuerpoInvalido = "{json-malformado";
    const res400 = await webhookPost(
      new Request("http://localhost:3000/api/banco/webhook", {
        method: "POST",
        headers: {
          [HEADER_WEBHOOK_TIMESTAMP]: ts,
          [HEADER_WEBHOOK_FIRMA]: calcularFirmaWebhookBanco(SECRETO_PRUEBA, ts, cuerpoInvalido),
        },
        body: cuerpoInvalido,
      }),
    );
    expect(res400.status).toBe(400);
  });
});
