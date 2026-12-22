import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AlmacenamientoDiscoLocal } from "../../src/integrations/almacenamiento";
import { FormatoInterbankCsv } from "../../src/integrations/banco";
import { ErrorAbonos } from "../../src/lib/abonos";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  crearServicioAbonos,
  type AbonoElegibleDTO,
  type CorridaPagosDetalleDTO,
  type EventoAuditoriaAbonosInput,
  type FondoAbonosDTO,
  type ParticipeCuentaDTO,
  type RepositorioAbonos,
} from "../../src/server/abonos";

const USER_BACKOFFICE: UsuarioAcceso = {
  id: "u-bo-1",
  email: "backoffice@ejemplo.pe",
  nombre: "Carlos Paredes",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-1", rol: "BACKOFFICE" }],
};

const USER_ADMIN: UsuarioAcceso = {
  id: "u-admin-1",
  email: "admin@ejemplo.pe",
  nombre: "Lucía Mendoza",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-1", rol: "ADMIN" }],
};

const USER_INVERSIONISTA: UsuarioAcceso = {
  id: "u-inv-1",
  email: "inv@ejemplo.pe",
  nombre: "Diego Morales",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fnd-1", rol: "INVERSIONISTA" }],
};

function crearRepoEnMemoria() {
  const fondos: FondoAbonosDTO[] = [
    { id: "fnd-1", codigo: "FND-AND-01", nombre: "Fondo Andino", moneda: "PEN" },
    { id: "fnd-2", codigo: "FND-PAC-02", nombre: "Fondo Pacífico", moneda: "USD" },
  ];

  const participes = new Map<string, ParticipeCuentaDTO>([
    [
      "prt-1",
      {
        id: "prt-1",
        nombre: "Diego Morales",
        documentoEnmascarado: "DNI ····4821",
        correo: "diego@ejemplo.pe",
        bancoAbono: null,
        tipoCuentaAbono: null,
        monedaCuentaAbono: null,
        numeroCuentaAbono: null,
        cuentaEnmascarada: null,
        fondosIds: ["fnd-1"],
        tieneAbonosProgramados: true,
      },
    ],
    [
      "prt-2",
      {
        id: "prt-2",
        nombre: "Lucía Paredes",
        documentoEnmascarado: "DNI ····3194",
        correo: "lucia@ejemplo.pe",
        bancoAbono: "Interbank",
        tipoCuentaAbono: "CORRIENTE",
        monedaCuentaAbono: "PEN",
        numeroCuentaAbono: "898-3000000932",
        cuentaEnmascarada: "Interbank ···0932",
        fondosIds: ["fnd-1"],
        tieneAbonosProgramados: true,
      },
    ],
  ]);

  const abonosElegibles: AbonoElegibleDTO[] = [
    {
      abonoId: "abn-1",
      suscripcionId: "sus-1",
      fondoId: "fnd-1",
      participeId: "prt-1",
      participeNombre: "Diego Morales",
      participeDocumento: "DNI ····4821",
      tipoAbono: "INTERES",
      fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
      moneda: "PEN",
      aporte: new Prisma.Decimal("150000.00"),
      rendimientoBruto: new Prisma.Decimal("4800.00"),
      bancoAbono: null,
      tipoCuentaAbono: null,
      monedaCuentaAbono: null,
      numeroCuentaAbono: null,
      cuentaEnmascarada: null,
    },
    {
      abonoId: "abn-2",
      suscripcionId: "sus-2",
      fondoId: "fnd-1",
      participeId: "prt-2",
      participeNombre: "Lucía Paredes",
      participeDocumento: "DNI ····3194",
      tipoAbono: "INTERES",
      fechaProgramada: new Date("2026-12-31T00:00:00.000Z"),
      moneda: "PEN",
      aporte: new Prisma.Decimal("50000.00"),
      rendimientoBruto: new Prisma.Decimal("1800.00"),
      bancoAbono: "Interbank",
      tipoCuentaAbono: "CORRIENTE",
      monedaCuentaAbono: "PEN",
      numeroCuentaAbono: "898-3000000932",
      cuentaEnmascarada: "Interbank ···0932",
    },
  ];

  const corridas = new Map<string, CorridaPagosDetalleDTO>();
  const auditorias: EventoAuditoriaAbonosInput[] = [];
  const abonosEstado = new Map<string, "PROGRAMADO" | "PAGADO">([
    ["abn-1", "PROGRAMADO"],
    ["abn-2", "PROGRAMADO"],
  ]);

  let seq = 1;

  const repositorio: RepositorioAbonos = {
    async listarFondos(fondosIds) {
      return fondosIds ? fondos.filter((f) => fondosIds.includes(f.id)) : fondos;
    },
    async obtenerFondo(fondoId) {
      return fondos.find((f) => f.id === fondoId) ?? null;
    },
    async listarCorridas(fondosIds) {
      return Array.from(corridas.values()).filter(
        (c) => !fondosIds || fondosIds.includes(c.fondoId),
      );
    },
    async obtenerCorrida(corridaId) {
      return corridas.get(corridaId) ?? null;
    },
    async listarGruposVencimiento() {
      return [];
    },
    async listarAbonosElegibles(fondoId, fechaPago) {
      const iso = fechaPago.toISOString().slice(0, 10);
      return abonosElegibles.filter(
        (a) => a.fondoId === fondoId && a.fechaProgramada.toISOString().slice(0, 10) === iso,
      );
    },
    async listarParticipesCuentas(fondosIds) {
      return Array.from(participes.values()).filter(
        (p) => !fondosIds || p.fondosIds.some((id) => fondosIds.includes(id)),
      );
    },
    async obtenerParticipeCuentas(participeId) {
      return participes.get(participeId) ?? null;
    },
    async crearCorrida(datos, auditoria) {
      const id = `cor-${seq++}`;
      const ahora = new Date("2026-12-21T15:00:00.000Z");
      const fondo = fondos.find((f) => f.id === datos.fondoId)!;
      const corrida: CorridaPagosDetalleDTO = {
        id,
        fondoId: datos.fondoId,
        fondo,
        fechaPago: datos.fechaPago,
        concepto: datos.concepto,
        moneda: datos.moneda,
        tasaRetencionIr: datos.tasaRetencionIr,
        estado: "POR_APROBAR",
        totalBruto: datos.totalBruto,
        totalRetencionIr: datos.totalRetencionIr,
        totalNeto: datos.totalNeto,
        cantidadItems: datos.cantidadItems,
        cantidadBanco: datos.cantidadBanco,
        cantidadManuales: datos.cantidadManuales,
        bancoFormato: datos.bancoFormato,
        preparadoPorId: datos.preparadoPorId,
        preparadoPorCorreo: datos.preparadoPorCorreo,
        preparadoPorNombre: "Carlos Paredes",
        aprobadoPorId: null,
        aprobadoPorCorreo: null,
        aprobadoPorNombre: null,
        aprobadoEn: null,
        archivoClave: null,
        archivoNombre: null,
        archivoMimeType: null,
        archivoHashSha256: null,
        archivoTamanoBytes: null,
        createdAt: ahora,
        updatedAt: ahora,
        items: datos.items.map((item, idx) => ({
          id: `itm-${idx + 1}`,
          corridaId: id,
          abonoId: item.abonoId,
          participeId: item.participeId,
          participeNombre: participes.get(item.participeId)!.nombre,
          participeDocumento: participes.get(item.participeId)!.documentoEnmascarado,
          tipoAbono: "INTERES",
          moneda: item.moneda,
          aporte: item.aporte,
          rendimientoBruto: item.rendimientoBruto,
          retencionIr: item.retencionIr,
          netoAPagar: item.netoAPagar,
          bancoDestino: item.bancoDestino,
          tipoCuentaDestino: item.tipoCuentaDestino,
          monedaCuentaDestino: item.monedaCuentaDestino,
          cuentaDestinoNumero: item.cuentaDestinoNumero,
          cuentaDestinoEnmascarada: item.cuentaDestinoEnmascarada,
          estado: "PENDIENTE",
          motivoManual: null,
          marcadoManualPorId: null,
          marcadoManualEn: null,
          fechaPagada: null,
          pagadoPorId: null,
          pagadoEn: null,
        })),
      };
      corridas.set(id, corrida);
      auditorias.push({ ...auditoria, entityId: id });
      return corrida;
    },
    async aprobarCorrida(datos, auditoria) {
      const corrida = corridas.get(datos.corridaId)!;
      corrida.estado = "ENVIADO_BANCO";
      corrida.aprobadoPorId = datos.aprobadoPorId;
      corrida.aprobadoPorCorreo = datos.aprobadoPorCorreo;
      corrida.aprobadoPorNombre = "Lucía Mendoza";
      corrida.aprobadoEn = datos.aprobadoEn;
      corrida.cantidadBanco = datos.cantidadBanco;
      corrida.cantidadManuales = datos.cantidadManuales;
      corrida.archivoClave = datos.archivoClave;
      corrida.archivoNombre = datos.archivoNombre;
      corrida.archivoMimeType = datos.archivoMimeType;
      corrida.archivoHashSha256 = datos.archivoHashSha256;
      corrida.archivoTamanoBytes = datos.archivoTamanoBytes;
      for (const item of corrida.items) {
        if (datos.itemIdsBanco.includes(item.id)) {
          item.estado = "ENVIADO_BANCO";
        }
      }
      auditorias.push(auditoria);
      return { ...corrida, items: corrida.items.map((item) => ({ ...item })) };
    },
    async anularCorrida(corridaId, auditoria) {
      const corrida = corridas.get(corridaId)!;
      corrida.estado = "ANULADA";
      auditorias.push(auditoria);
      return { ...corrida, items: corrida.items.map((item) => ({ ...item })) };
    },
    async marcarItemManual(params, auditoria) {
      const corrida = corridas.get(params.corridaId)!;
      const item = corrida.items.find((i) => i.id === params.itemId)!;
      item.estado = "MANUAL";
      item.motivoManual = params.motivoManual;
      item.marcadoManualPorId = params.actorId;
      item.marcadoManualEn = params.ahora;
      corrida.cantidadManuales = corrida.items.filter((i) => i.estado === "MANUAL").length;
      corrida.cantidadBanco = corrida.items.length - corrida.cantidadManuales;
      auditorias.push(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async restaurarItemABanco(params, auditoria) {
      const corrida = corridas.get(params.corridaId)!;
      const item = corrida.items.find((i) => i.id === params.itemId)!;
      item.estado = "PENDIENTE";
      item.motivoManual = null;
      corrida.cantidadManuales = corrida.items.filter((i) => i.estado === "MANUAL").length;
      corrida.cantidadBanco = corrida.items.length - corrida.cantidadManuales;
      auditorias.push(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async marcarItemsPagados(params, auditoria) {
      const corrida = corridas.get(params.corridaId)!;
      for (const item of corrida.items) {
        if (params.itemIds.includes(item.id)) {
          item.estado = "PAGADO";
          item.fechaPagada = params.fechaPagada;
          abonosEstado.set(item.abonoId, "PAGADO");
        }
      }
      corrida.estado = params.nuevoEstadoCorrida;
      auditorias.push(auditoria);
      return { ...corrida, items: corrida.items.map((i) => ({ ...i })) };
    },
    async actualizarCuentaParticipe(params, auditoria) {
      const p = participes.get(params.participeId)!;
      const actualizado: ParticipeCuentaDTO = {
        ...p,
        bancoAbono: params.bancoAbono,
        tipoCuentaAbono: params.tipoCuentaAbono,
        monedaCuentaAbono: params.monedaCuentaAbono,
        numeroCuentaAbono: params.numeroCuentaAbono,
        cuentaEnmascarada: params.cuentaEnmascarada,
      };
      participes.set(params.participeId, actualizado);
      for (const corrida of corridas.values()) {
        if (corrida.estado === "POR_APROBAR") {
          for (const item of corrida.items) {
            if (item.participeId === params.participeId && item.estado === "PENDIENTE") {
              item.bancoDestino = params.bancoAbono;
              item.tipoCuentaDestino = params.tipoCuentaAbono;
              item.monedaCuentaDestino = params.monedaCuentaAbono;
              item.cuentaDestinoNumero = params.numeroCuentaAbono;
              item.cuentaDestinoEnmascarada = params.cuentaEnmascarada;
            }
          }
        }
      }
      auditorias.push(auditoria);
      return actualizado;
    },
    async registrarAuditoria(evento) {
      auditorias.push(evento);
    },
  };

  return { repositorio, auditorias, abonosEstado, abonosElegibles };
}

describe("servicio de abonos y doble control", () => {
  let tmpDir = "";

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-abonos-test-"));
  });

  afterEach(async () => {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("impide acceso a inversionistas y a fondos no asignados", async () => {
    const { repositorio } = crearRepoEnMemoria();
    const servicio = crearServicioAbonos({
      repositorio,
      almacenamiento: new AlmacenamientoDiscoLocal(tmpDir),
      formatoPagos: new FormatoInterbankCsv(),
    });

    await expect(servicio.listarCorridas(null)).rejects.toMatchObject({ statusHttp: 401 });
    await expect(servicio.listarCorridas(USER_INVERSIONISTA)).rejects.toMatchObject({
      statusHttp: 403,
    });
    await expect(
      servicio.previsualizarCorrida(USER_BACKOFFICE, {
        fondoId: "fnd-2",
        fecha: "2026-12-31",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });
  });

  it("exige doble control, valida cuentas bancarias, genera CSV, audita descargas y marca pagos", async () => {
    const { repositorio, auditorias, abonosEstado } = crearRepoEnMemoria();
    const almacenamiento = new AlmacenamientoDiscoLocal(tmpDir);
    const servicio = crearServicioAbonos({
      repositorio,
      almacenamiento,
      formatoPagos: new FormatoInterbankCsv(),
      ahora: () => new Date("2026-12-21T16:00:00.000Z"),
    });

    const corrida = await servicio.prepararCorrida(
      USER_BACKOFFICE,
      {
        fondoId: "fnd-1",
        fecha: "2026-12-31",
        concepto: "Rendimiento trimestral dic 2026",
        tasaRetencionIr: "5.00",
      },
      "127.0.0.1",
    );

    expect(corrida.estado).toBe("POR_APROBAR");
    expect(corrida.totalBruto.toFixed(2)).toBe("6600.00");
    expect(corrida.totalRetencionIr.toFixed(2)).toBe("330.00");
    expect(corrida.totalNeto.toFixed(2)).toBe("6270.00");

    // Doble control: quien prepara NO puede aprobar
    await expect(servicio.aprobarCorrida(USER_BACKOFFICE, corrida.id)).rejects.toMatchObject({
      codigo: "DOBLE_CONTROL_REQUERIDO",
      statusHttp: 403,
    });

    // Bloquea aprobación porque Diego Morales aún no tiene cuenta bancaria
    await expect(servicio.aprobarCorrida(USER_ADMIN, corrida.id)).rejects.toMatchObject({
      codigo: "CUENTAS_INCOMPLETAS",
      statusHttp: 400,
    });

    // Pasar a manual y restaurar antes de aprobar
    const itemDiego = corrida.items.find((i) => i.participeId === "prt-1")!;
    const corridaManual = await servicio.pasarItemAManual(USER_BACKOFFICE, {
      corridaId: corrida.id,
      itemId: itemDiego.id,
      motivo: "Cuenta en actualización con tesorería",
    });
    expect(corridaManual.cantidadManuales).toBe(1);
    expect(corridaManual.cantidadBanco).toBe(1);

    const corridaRestaurada = await servicio.restaurarItemABanco(USER_BACKOFFICE, {
      corridaId: corrida.id,
      itemId: itemDiego.id,
    });
    expect(corridaRestaurada.cantidadManuales).toBe(0);

    // Registrar cuenta de Diego en PEN (debe sincronizar el ítem pendiente sin exponer número en AuditLog)
    await servicio.actualizarCuentaParticipe(USER_BACKOFFICE, "prt-1", {
      bancoAbono: "BCP",
      tipoCuentaAbono: "CORRIENTE",
      monedaCuentaAbono: "PEN",
      numeroCuentaAbono: "193-9999999-0-44",
    });

    const auditCuenta = auditorias.find((a) => a.action === "PARTICIPE_CUENTA_ABONO_ACTUALIZADA");
    expect(JSON.stringify(auditCuenta?.metadata)).not.toContain("193-9999999-0-44");
    expect(JSON.stringify(auditCuenta?.metadata)).toContain("BCP ···9044");

    // Aprobación por otro usuario autorizado (ADMIN)
    const aprobada = await servicio.aprobarCorrida(USER_ADMIN, corrida.id, "127.0.0.2");
    expect(aprobada.estado).toBe("ENVIADO_BANCO");
    expect(aprobada.archivoNombre).toMatch(/^pagos_masivos_IBK_FND-AND-01_20261231_PEN_/);
    expect(aprobada.items.every((i) => i.estado === "ENVIADO_BANCO")).toBe(true);

    // Descarga auditada e integridad verificada
    const descarga = await servicio.descargarArchivoCorrida(USER_ADMIN, corrida.id, "127.0.0.3");
    const csv = descarga.bytes.toString("utf8");
    expect(csv).toContain("Diego Morales");
    expect(csv).toContain("4560.00");
    expect(csv).toContain("1710.00");
    expect(auditorias.some((a) => a.action === "CORRIDA_ARCHIVO_DESCARGADO")).toBe(true);

    // No se puede anular una corrida ya aprobada
    await expect(
      servicio.anularCorrida(USER_ADMIN, corrida.id, "Intento posterior"),
    ).rejects.toThrowError(ErrorAbonos);

    // Marcar pagado uno a uno -> PAGADA_PARCIAL
    const parcial = await servicio.marcarItemPagado(USER_ADMIN, {
      corridaId: corrida.id,
      itemId: aprobada.items[0]!.id,
      fechaPagada: "2026-12-31",
    });
    expect(parcial.estado).toBe("PAGADA_PARCIAL");
    expect(abonosEstado.get(aprobada.items[0]!.abonoId)).toBe("PAGADO");

    // Marcar pagado en bloque el restante -> PAGADA
    const pagada = await servicio.marcarItemsPagadosBloque(USER_ADMIN, {
      corridaId: corrida.id,
      itemIds: [aprobada.items[1]!.id],
      fechaPagada: "2026-12-31",
    });
    expect(pagada.estado).toBe("PAGADA");
    expect(abonosEstado.get(aprobada.items[1]!.abonoId)).toBe("PAGADO");

    // Verificar acciones de auditoría
    const acciones = auditorias.map((a) => a.action);
    expect(acciones).toContain("CORRIDA_PAGOS_PREPARADA");
    expect(acciones).toContain("CORRIDA_ITEM_MANUAL");
    expect(acciones).toContain("CORRIDA_ITEM_BANCO_RESTAURADO");
    expect(acciones).toContain("PARTICIPE_CUENTA_ABONO_ACTUALIZADA");
    expect(acciones).toContain("CORRIDA_PAGOS_APROBADA");
    expect(acciones).toContain("CORRIDA_ARCHIVO_DESCARGADO");
    expect(acciones).toContain("CORRIDA_ITEM_PAGADO");
    expect(acciones).toContain("CORRIDA_ITEMS_PAGADOS_BLOQUE");
  });

  it("excluye del CSV un ítem pasado a manual y detecta corrupción de archivo al descargar", async () => {
    const { repositorio } = crearRepoEnMemoria();
    const almacenamiento = new AlmacenamientoDiscoLocal(tmpDir);
    const servicio = crearServicioAbonos({
      repositorio,
      almacenamiento,
      formatoPagos: new FormatoInterbankCsv(),
    });

    const corrida = await servicio.prepararCorrida(USER_ADMIN, {
      fondoId: "fnd-1",
      fecha: "2026-12-31",
      concepto: "Prueba exclusión manual",
      tasaRetencionIr: "5",
    });

    // Incluso un ADMIN no puede auto-aprobar la corrida que preparó
    await expect(servicio.aprobarCorrida(USER_ADMIN, corrida.id)).rejects.toMatchObject({
      codigo: "DOBLE_CONTROL_REQUERIDO",
      statusHttp: 403,
    });

    const itemDiego = corrida.items.find((i) => i.participeId === "prt-1")!;
    await servicio.pasarItemAManual(USER_ADMIN, {
      corridaId: corrida.id,
      itemId: itemDiego.id,
      motivo: "Se abonará por cheque de gerencia",
    });

    const aprobada = await servicio.aprobarCorrida(USER_BACKOFFICE, corrida.id);
    expect(aprobada.cantidadBanco).toBe(1);
    expect(aprobada.cantidadManuales).toBe(1);
    expect(aprobada.archivoClave).toBeTruthy();

    const descarga = await servicio.descargarArchivoCorrida(USER_BACKOFFICE, corrida.id);
    const csv = descarga.bytes.toString("utf8");
    expect(csv).toContain("Lucía Paredes");
    expect(csv).not.toContain("Diego Morales");

    // Simular alteración del archivo en disco
    await almacenamiento.guardar(
      aprobada.archivoClave!,
      Buffer.from("alterado", "utf8"),
      "text/csv",
    );
    await expect(
      servicio.descargarArchivoCorrida(USER_BACKOFFICE, corrida.id),
    ).rejects.toMatchObject({
      codigo: "INTEGRIDAD_INVALIDA",
      statusHttp: 500,
    });
  });
});
