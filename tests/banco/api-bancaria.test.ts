import { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiBancariaBbva,
  ApiBancariaInterbank,
  ApiBancariaSimulada,
  esFondoActivoApiBancaria,
  obtenerApiBancaria,
  obtenerFondosActivosApiBancaria,
  resolverProveedorApiBancaria,
  type SolicitudEnvioCorridaApi,
} from "../../src/integrations/banco";

function crearSolicitudValida(
  overrides?: Partial<SolicitudEnvioCorridaApi>,
): SolicitudEnvioCorridaApi {
  return {
    corridaId: "cor-test-001",
    claveIdempotencia: "corrida:cor-test-001",
    fondoCodigo: "FND-AND-01",
    fondoNombre: "Fondo Andino",
    fechaPago: new Date("2026-12-31T00:00:00.000Z"),
    concepto: "Rendimiento trimestral dic 2026",
    moneda: "PEN",
    montoTotalNeto: new Prisma.Decimal("6270.00"),
    instrucciones: [
      {
        claveIdempotencia: "cor-test-001:itm-1",
        corridaId: "cor-test-001",
        itemId: "itm-1",
        abonoId: "abn-1",
        referenciaExterna: "LB-REF001",
        beneficiario: "Diego Morales",
        tipoDocumento: "DNI",
        documentoReferencia: "DNI ····4821",
        bancoDestino: "BCP",
        tipoCuentaDestino: "CORRIENTE",
        monedaCuentaDestino: "PEN",
        numeroCuentaDestino: "193-9999999-0-44",
        moneda: "PEN",
        montoNeto: new Prisma.Decimal("4560.00"),
        concepto: "Rendimiento trimestral dic 2026",
      },
      {
        claveIdempotencia: "cor-test-001:itm-2",
        corridaId: "cor-test-001",
        itemId: "itm-2",
        abonoId: "abn-2",
        referenciaExterna: "LB-REF002",
        beneficiario: "Lucía Paredes",
        tipoDocumento: "DNI",
        documentoReferencia: "DNI ····3194",
        bancoDestino: "Interbank",
        tipoCuentaDestino: "CORRIENTE",
        monedaCuentaDestino: "PEN",
        numeroCuentaDestino: "898-3000000932",
        moneda: "PEN",
        montoNeto: new Prisma.Decimal("1710.00"),
        concepto: "Rendimiento trimestral dic 2026",
      },
    ],
    ...overrides,
  };
}

describe("adaptadores de ApiBancaria", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("envía una corrida válida en modo simulado sin llamadas HTTP externas y permite consultar su estado", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("ApiBancariaSimulada no debe hacer llamadas de red.");
    });

    const ahoraFijo = new Date("2026-12-22T00:10:00.000Z");
    const api = new ApiBancariaSimulada({ ahora: () => ahoraFijo });
    const solicitud = crearSolicitudValida();

    const envio = await api.enviarCorrida(solicitud);
    expect(envio.ok).toBe(true);
    if (!envio.ok) return;

    expect(envio.proveedor).toBe("simulado");
    expect(envio.duplicado).toBe(false);
    expect(envio.estado).toBe("RECIBIDA");
    expect(envio.idLoteBanco).toMatch(/^sim-lote-/);
    expect(envio.instrucciones).toHaveLength(2);
    expect(envio.instrucciones.every((i) => !i.duplicado && i.estado === "RECIBIDO")).toBe(true);
    expect(JSON.stringify(envio)).not.toContain("193-9999999-0-44");
    expect(JSON.stringify(envio)).not.toContain("898-3000000932");
    expect(fetchSpy).not.toHaveBeenCalled();

    // Reintento idempotente: devuelve el mismo lote y referencias con duplicado: true
    const reintento = await api.enviarCorrida(solicitud);
    expect(reintento.ok).toBe(true);
    if (!reintento.ok) return;
    expect(reintento.duplicado).toBe(true);
    expect(reintento.idLoteBanco).toBe(envio.idLoteBanco);
    expect(reintento.instrucciones.map((i) => i.referenciaBanco)).toEqual(
      envio.instrucciones.map((i) => i.referenciaBanco),
    );
    expect(reintento.instrucciones.every((i) => i.duplicado)).toBe(true);

    // Simular pago parcial y consultar estado
    const actualizado = api.simularEstadoInstruccion({
      idLoteBanco: envio.idLoteBanco,
      claveIdempotencia: "cor-test-001:itm-1",
      estado: "PAGADO",
      fechaPagada: new Date("2026-12-31T00:00:00.000Z"),
    });
    expect(actualizado).toBe(true);

    const consulta = await api.consultarEstado({
      corridaId: solicitud.corridaId,
      idLoteBanco: envio.idLoteBanco,
    });
    expect(consulta.ok).toBe(true);
    if (!consulta.ok) return;
    expect(consulta.estado).toBe("PARCIAL");
    expect(consulta.instrucciones[0]?.estado).toBe("PAGADO");
    expect(consulta.instrucciones[1]?.estado).toBe("RECIBIDO");

    // Lote inexistente
    const noExiste = await api.consultarEstado({
      corridaId: solicitud.corridaId,
      idLoteBanco: "sim-lote-inexistente",
    });
    expect(noExiste.ok).toBe(false);
    if (!noExiste.ok) {
      expect(noExiste.codigoError).toBe("LOTE_NO_ENCONTRADO");
    }
  });

  it("valida moneda, cuentas, montos positivos, duplicados en lote y consistencia del total", async () => {
    const api = new ApiBancariaSimulada();

    const base = crearSolicitudValida();

    const vacio = await api.enviarCorrida({
      ...base,
      instrucciones: [],
      montoTotalNeto: new Prisma.Decimal("0.00"),
    });
    expect(vacio.ok).toBe(false);
    if (!vacio.ok) expect(vacio.codigoError).toBe("LOTE_VACIO");

    const monedaMixta = await api.enviarCorrida({
      ...base,
      instrucciones: [{ ...base.instrucciones[0]!, moneda: "USD" }],
      montoTotalNeto: new Prisma.Decimal("4560.00"),
    });
    expect(monedaMixta.ok).toBe(false);
    if (!monedaMixta.ok) expect(monedaMixta.codigoError).toBe("MONEDA_MIXTA");

    const cuentaOtraMoneda = await api.enviarCorrida({
      ...base,
      instrucciones: [{ ...base.instrucciones[0]!, monedaCuentaDestino: "USD" }],
      montoTotalNeto: new Prisma.Decimal("4560.00"),
    });
    expect(cuentaOtraMoneda.ok).toBe(false);
    if (!cuentaOtraMoneda.ok) expect(cuentaOtraMoneda.codigoError).toBe("CUENTA_MONEDA_DISTINTA");

    const montoCero = await api.enviarCorrida({
      ...base,
      instrucciones: [{ ...base.instrucciones[0]!, montoNeto: new Prisma.Decimal("0.00") }],
      montoTotalNeto: new Prisma.Decimal("0.00"),
    });
    expect(montoCero.ok).toBe(false);
    if (!montoCero.ok) expect(montoCero.codigoError).toBe("MONTO_INVALIDO");

    const totalIncorrecto = await api.enviarCorrida({
      ...base,
      montoTotalNeto: new Prisma.Decimal("9999.00"),
    });
    expect(totalIncorrecto.ok).toBe(false);
    if (!totalIncorrecto.ok) expect(totalIncorrecto.codigoError).toBe("MONTO_TOTAL_NO_COINCIDE");

    const duplicadaEnLote = await api.enviarCorrida({
      ...base,
      instrucciones: [
        base.instrucciones[0]!,
        { ...base.instrucciones[1]!, claveIdempotencia: base.instrucciones[0]!.claveIdempotencia },
      ],
    });
    expect(duplicadaEnLote.ok).toBe(false);
    if (!duplicadaEnLote.ok) {
      expect(duplicadaEnLote.codigoError).toBe("INSTRUCCION_DUPLICADA_EN_LOTE");
    }
  });

  it("mantiene esqueletos BBVA e Interbank seguros sin credenciales ni llamadas de red", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("Los esqueletos no deben invocar fetch.");
    });

    const solicitud = crearSolicitudValida();

    const bbvaSinEnv = new ApiBancariaBbva({}, {});
    const resBbvaSin = await bbvaSinEnv.enviarCorrida(solicitud);
    expect(resBbvaSin.ok).toBe(false);
    if (!resBbvaSin.ok) {
      expect(resBbvaSin.codigoError).toBe("PROVEEDOR_NO_CONFIGURADO");
      expect(resBbvaSin.reintentable).toBe(false);
    }

    const bbvaConEnv = new ApiBancariaBbva(
      {},
      {
        BBVA_API_BASE_URL: "https://sandbox.ejemplo.invalid",
        BBVA_API_CLIENT_ID: "cli-ficticio",
        BBVA_API_CLIENT_SECRET: "sec-ficticio-no-filtrar",
        BBVA_API_CONVENIO_CODIGO: "CONV-001",
      },
    );
    const resBbvaCon = await bbvaConEnv.enviarCorrida(solicitud);
    expect(resBbvaCon.ok).toBe(false);
    if (!resBbvaCon.ok) {
      expect(resBbvaCon.codigoError).toBe("INTEGRACION_PENDIENTE");
      expect(resBbvaCon.error).not.toContain("sec-ficticio-no-filtrar");
    }
    const consultaBbva = await bbvaConEnv.consultarEstado({
      corridaId: "cor-1",
      idLoteBanco: "lote-1",
    });
    expect(consultaBbva.ok).toBe(false);

    const ibkSinEnv = new ApiBancariaInterbank({}, {});
    const resIbkSin = await ibkSinEnv.enviarCorrida(solicitud);
    expect(resIbkSin.ok).toBe(false);
    if (!resIbkSin.ok) {
      expect(resIbkSin.codigoError).toBe("PROVEEDOR_NO_CONFIGURADO");
    }

    const ibkConEnv = new ApiBancariaInterbank(
      {},
      {
        INTERBANK_API_BASE_URL: "https://sandbox.ejemplo.invalid",
        INTERBANK_API_CLIENT_ID: "ibk-cli-ficticio",
        INTERBANK_API_CLIENT_SECRET: "ibk-sec-ficticio-no-filtrar",
        INTERBANK_API_SUBSCRIPTION_KEY: "ibk-sub-ficticia",
      },
    );
    const resIbkCon = await ibkConEnv.enviarCorrida(solicitud);
    expect(resIbkCon.ok).toBe(false);
    if (!resIbkCon.ok) {
      expect(resIbkCon.codigoError).toBe("INTEGRACION_PENDIENTE");
      expect(resIbkCon.error).not.toContain("ibk-sec-ficticio-no-filtrar");
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("resuelve proveedor y fondos activos desde variables de entorno", () => {
    expect(resolverProveedorApiBancaria({})).toBe("simulado");
    expect(resolverProveedorApiBancaria({ BANCO_API_PROVEEDOR: "otro" })).toBe("simulado");
    expect(resolverProveedorApiBancaria({ BANCO_API_PROVEEDOR: "BBVA" })).toBe("bbva");
    expect(resolverProveedorApiBancaria({ BANCO_API_PROVEEDOR: " interbank " })).toBe("interbank");

    expect(obtenerApiBancaria({}).proveedor).toBe("simulado");
    expect(obtenerApiBancaria({ BANCO_API_PROVEEDOR: "bbva" }).proveedor).toBe("bbva");
    expect(obtenerApiBancaria({ BANCO_API_PROVEEDOR: "interbank" }).proveedor).toBe("interbank");

    expect(obtenerFondosActivosApiBancaria({})).toEqual({
      todos: false,
      codigos: new Set<string>(),
    });
    expect(esFondoActivoApiBancaria("FND-AND-01", {})).toBe(false);
    expect(esFondoActivoApiBancaria("FND-AND-01", { BANCO_API_FONDOS_ACTIVOS: "  " })).toBe(false);

    const envLista = { BANCO_API_FONDOS_ACTIVOS: "fnd-and-01, FND-PAC-02 ," };
    expect(esFondoActivoApiBancaria("FND-AND-01", envLista)).toBe(true);
    expect(esFondoActivoApiBancaria("fnd-pac-02", envLista)).toBe(true);
    expect(esFondoActivoApiBancaria("FND-OTR-03", envLista)).toBe(false);

    expect(esFondoActivoApiBancaria("CUALQUIERA", { BANCO_API_FONDOS_ACTIVOS: "*" })).toBe(true);
  });
});
