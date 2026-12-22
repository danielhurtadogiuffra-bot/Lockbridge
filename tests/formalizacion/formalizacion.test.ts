import { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it } from "vitest";
import type { AlmacenamientoArchivos } from "../../src/integrations/almacenamiento";
import { ErrorArchivoNoEncontrado } from "../../src/integrations/almacenamiento";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  DESCRIPCION_TIPO_OPERACION_FORMALIZACION,
  ETIQUETA_ESTADO_FORMALIZACION,
  ETIQUETA_VIA_FORMALIZACION,
  ErrorFormalizacion,
  calcularProgresoFormalizacion,
  obtenerPlantillaFormalizacion,
} from "../../src/lib/formalizacion";
import {
  crearServicioFormalizacion,
  type CuentaBancariaFondoDTO,
  type DesembolsoRegistro,
  type DocumentoFormalizacionRegistro,
  type FondoFormalizacionDTO,
  type ItemParaInicializar,
  type OperacionFormalizacionRegistro,
  type RegistroAuditoriaFormalizacion,
  type RepositorioFormalizacion,
} from "../../src/server/formalizacion";

function crearAlmacenamientoMemoria(): AlmacenamientoArchivos & { blobs: Map<string, Buffer> } {
  const blobs = new Map<string, Buffer>();
  return {
    blobs,
    async guardar(clave, contenido, contentType) {
      const buf = Buffer.isBuffer(contenido) ? Buffer.from(contenido) : Buffer.from(contenido);
      blobs.set(clave, buf);
      return { clave, contentType, tamanoBytes: buf.byteLength };
    },
    async leer(clave) {
      const buf = blobs.get(clave);
      if (!buf) {
        throw new ErrorArchivoNoEncontrado(clave);
      }
      return buf;
    },
    async existe(clave) {
      return blobs.has(clave);
    },
  };
}

function crearRepositorioMemoria() {
  const fondos = new Map<string, FondoFormalizacionDTO>();
  const cuentas = new Map<string, CuentaBancariaFondoDTO>();
  const operaciones = new Map<string, OperacionFormalizacionRegistro>();
  const documentos = new Map<
    string,
    { documento: DocumentoFormalizacionRegistro; operacionId: string }
  >();
  const auditorias: RegistroAuditoriaFormalizacion[] = [];
  let seq = 1;

  const nextId = (prefijo: string) => `${prefijo}-${seq++}`;

  const clonarOp = (op: OperacionFormalizacionRegistro): OperacionFormalizacionRegistro => ({
    ...op,
    fondo: op.fondo ? { ...op.fondo } : null,
    itemsFormalizacion: [...op.itemsFormalizacion]
      .sort((a, b) => a.orden - b.orden)
      .map((item) => ({
        ...item,
        documento: item.documento ? { ...item.documento } : null,
      })),
    expedienteFormalizacion: op.expedienteFormalizacion ? { ...op.expedienteFormalizacion } : null,
    desembolso: op.desembolso
      ? { ...op.desembolso, cuentaFondo: { ...op.desembolso.cuentaFondo } }
      : null,
    actaVigente: op.actaVigente ? { ...op.actaVigente } : null,
  });

  const repo: RepositorioFormalizacion = {
    async listarFondos(fondosIds) {
      const todos = Array.from(fondos.values()).filter(
        (f) => !fondosIds || fondosIds.includes(f.id),
      );
      return todos.map((fondo) => {
        const ops = Array.from(operaciones.values()).filter((op) => op.fondoId === fondo.id);
        return {
          ...fondo,
          totalOperaciones: ops.length,
          enFormalizacion: ops.filter((op) => op.etapa === "FORMALIZACION").length,
          desembolsadas: ops.filter((op) => op.etapa === "DESEMBOLSADO" || op.desembolso !== null)
            .length,
        };
      });
    },

    async listarOperacionesPorFondo(fondoId) {
      return Array.from(operaciones.values())
        .filter((op) => op.fondoId === fondoId)
        .map(clonarOp);
    },

    async obtenerOperacionPorId(operacionId) {
      const op = operaciones.get(operacionId);
      return op ? clonarOp(op) : null;
    },

    async obtenerItemConOperacion(itemId) {
      for (const op of operaciones.values()) {
        const item = op.itemsFormalizacion.find((i) => i.id === itemId);
        if (item) {
          return {
            item: { ...item, documento: item.documento ? { ...item.documento } : null },
            operacion: clonarOp(op),
          };
        }
      }
      return null;
    },

    async inicializarChecklistSiVacio(operacionId, items: readonly ItemParaInicializar[]) {
      const op = operaciones.get(operacionId);
      if (!op || op.itemsFormalizacion.length > 0) {
        return;
      }
      const ahora = new Date("2026-12-22T15:00:00.000Z");
      op.itemsFormalizacion = items.map((item) => ({
        id: nextId("itm"),
        operacionId,
        orden: item.orden,
        nombre: item.nombre,
        firmantes: item.firmantes,
        via: item.via,
        esOpcional: item.esOpcional,
        estado: item.estado,
        documentoId: null,
        notas: null,
        actualizadoPorId: null,
        actualizadoPorCorreo: null,
        createdAt: ahora,
        updatedAt: ahora,
        documento: null,
      }));
    },

    async reemplazarChecklistSiSinAvance(operacionId, items: readonly ItemParaInicializar[]) {
      const op = operaciones.get(operacionId);
      if (!op) {
        return;
      }
      const tieneAvance = op.itemsFormalizacion.some(
        (i) => i.estado === "FIRMADO" || i.estado === "EN_FIRMA" || i.documentoId !== null,
      );
      if (tieneAvance) {
        return;
      }
      op.itemsFormalizacion = [];
      await this.inicializarChecklistSiVacio(operacionId, items);
    },

    async actualizarItem(params, auditoria) {
      for (const op of operaciones.values()) {
        const item = op.itemsFormalizacion.find((i) => i.id === params.itemId);
        if (item) {
          item.estado = params.estado;
          item.via = params.via;
          item.firmantes = params.firmantes;
          item.notas = params.notas;
          item.actualizadoPorId = params.actualizadoPorId;
          item.actualizadoPorCorreo = params.actualizadoPorCorreo;
          item.updatedAt = new Date("2026-12-22T15:10:00.000Z");
          auditorias.push(auditoria);
          return;
        }
      }
    },

    async adjuntarDocumentoItem(params, auditoria) {
      for (const op of operaciones.values()) {
        const item = op.itemsFormalizacion.find((i) => i.id === params.itemId);
        if (item) {
          let maxVer = 0;
          for (const d of documentos.values()) {
            if (
              d.documento.fondoId === params.fondoId &&
              d.documento.codigoDocumento === params.codigoDocumento
            ) {
              maxVer = Math.max(maxVer, d.documento.version);
            }
          }
          const doc: DocumentoFormalizacionRegistro = {
            id: nextId("doc"),
            fondoId: params.fondoId,
            codigoDocumento: params.codigoDocumento,
            nombre: params.nombreDocumento,
            nombreArchivo: params.nombreArchivo,
            mimeType: params.mimeType,
            tamanoBytes: params.tamanoBytes,
            version: maxVer + 1,
            ruta: params.ruta,
            hashSha256: params.hashSha256,
            visibleParaInversionistas: false,
            createdAt: new Date("2026-12-22T15:20:00.000Z"),
          };
          documentos.set(doc.id, { documento: doc, operacionId: op.id });
          item.documentoId = doc.id;
          item.documento = doc;
          item.actualizadoPorId = params.subidoPorId;
          item.actualizadoPorCorreo = params.subidoPorCorreo;
          auditorias.push({
            ...auditoria,
            metadata: { ...(auditoria.metadata ?? {}), documentoId: doc.id, version: doc.version },
          });
          return doc;
        }
      }
      throw new Error("Ítem no encontrado en memoria");
    },

    async obtenerDocumentoFormalizacion(documentoId) {
      const reg = documentos.get(documentoId);
      return reg ? { documento: { ...reg.documento }, operacionId: reg.operacionId } : null;
    },

    async listarCuentasPorFondo(fondoId) {
      return Array.from(cuentas.values())
        .filter((c) => c.fondoId === fondoId)
        .map((c) => ({ ...c }));
    },

    async obtenerCuentaFondoPorId(cuentaId) {
      const c = cuentas.get(cuentaId);
      return c ? { ...c } : null;
    },

    async guardarCitaNotaria(params, auditoria) {
      const op = operaciones.get(params.operacionId);
      if (!op) {
        return;
      }
      const ahora = new Date("2026-12-22T15:30:00.000Z");
      op.expedienteFormalizacion = {
        id: op.expedienteFormalizacion?.id ?? nextId("exp"),
        operacionId: op.id,
        notariaNombre: params.notariaNombre,
        citaNotariaFecha: params.citaNotariaFecha,
        citaNotariaFirmantes: params.citaNotariaFirmantes,
        citaNotariaNotas: params.citaNotariaNotas,
        actualizadoPorId: params.actualizadoPorId,
        actualizadoPorCorreo: params.actualizadoPorCorreo,
        createdAt: op.expedienteFormalizacion?.createdAt ?? ahora,
        updatedAt: ahora,
      };
      auditorias.push(auditoria);
    },

    async registrarDesembolso(params, auditoria) {
      const op = operaciones.get(params.operacionId);
      if (!op) {
        throw new ErrorFormalizacion("Operación no encontrada", "OPERACION_NO_ENCONTRADA", 404);
      }
      if (op.desembolso) {
        throw new ErrorFormalizacion("Ya desembolsada", "DESEMBOLSO_DUPLICADO", 409);
      }
      const progreso = calcularProgresoFormalizacion(op.itemsFormalizacion);
      if (!progreso.todosCompletos) {
        throw new ErrorFormalizacion("Checklist incompleto", "CHECKLIST_INCOMPLETO", 409);
      }
      const cuenta = cuentas.get(params.cuentaFondoId);
      if (!cuenta || cuenta.fondoId !== params.fondoId) {
        throw new ErrorFormalizacion("Cuenta de otro fondo", "CUENTA_OTRO_FONDO", 400);
      }
      if (cuenta.moneda !== params.moneda) {
        throw new ErrorFormalizacion("Moneda distinta", "MONEDA_CUENTA_DISTINTA", 400);
      }
      const desembolso: DesembolsoRegistro = {
        id: nextId("des"),
        operacionId: op.id,
        cuentaFondoId: params.cuentaFondoId,
        fecha: params.fecha,
        monto: params.monto,
        moneda: params.moneda,
        referenciaBancaria: params.referenciaBancaria,
        notas: params.notas,
        registradoPorId: params.registradoPorId,
        registradoPorCorreo: params.registradoPorCorreo,
        createdAt: params.ahora,
        cuentaFondo: { ...cuenta },
      };
      op.desembolso = desembolso;
      op.etapa = "DESEMBOLSADO";
      op.estado = "VIGENTE";
      op.proximaAccion = params.proximaAccion;
      auditorias.push({
        ...auditoria,
        metadata: { ...(auditoria.metadata ?? {}), desembolsoId: desembolso.id },
      });
      return desembolso;
    },

    async registrarAuditoria(auditoria) {
      auditorias.push(auditoria);
    },
  };

  return { repo, fondos, cuentas, operaciones, documentos, auditorias };
}

function crearEscenarioBase() {
  const { repo, fondos, cuentas, operaciones, documentos, auditorias } = crearRepositorioMemoria();
  const almacenamiento = crearAlmacenamientoMemoria();

  fondos.set("f1", {
    id: "f1",
    codigo: "FND-AND-01",
    nombre: "Fondo Andino I",
    moneda: "PEN",
    estado: "ACTIVO",
    totalOperaciones: 0,
    enFormalizacion: 0,
    desembolsadas: 0,
  });
  fondos.set("f2", {
    id: "f2",
    codigo: "FND-PAC-02",
    nombre: "Fondo Pacífico II",
    moneda: "USD",
    estado: "ACTIVO",
    totalOperaciones: 0,
    enFormalizacion: 0,
    desembolsadas: 0,
  });

  cuentas.set("cta-f1-pen", {
    id: "cta-f1-pen",
    fondoId: "f1",
    banco: "BCP",
    moneda: "PEN",
    numeroEnmascarado: "BCP ···4102",
  });
  cuentas.set("cta-f1-usd", {
    id: "cta-f1-usd",
    fondoId: "f1",
    banco: "Interbank",
    moneda: "USD",
    numeroEnmascarado: "Interbank ···1122",
  });
  cuentas.set("cta-f2-usd", {
    id: "cta-f2-usd",
    fondoId: "f2",
    banco: "BBVA",
    moneda: "USD",
    numeroEnmascarado: "BBVA ···2745",
  });

  operaciones.set("op-prestamo", {
    id: "op-prestamo",
    fondoId: "f1",
    fondo: { id: "f1", codigo: "FND-AND-01", nombre: "Fondo Andino I", moneda: "PEN" },
    nombre: "Mutuo M8",
    tipo: "PRESTAMO",
    monto: new Prisma.Decimal("1100000.00"),
    moneda: "PEN",
    estado: "EN_COMITE",
    etapa: "FORMALIZACION",
    proximaAccion: "Completar formalización",
    originadorNombre: "Metrópoli SAC",
    itemsFormalizacion: [],
    expedienteFormalizacion: null,
    desembolso: null,
    actaVigente: null,
  });

  operaciones.set("op-bono", {
    id: "op-bono",
    fondoId: "f2",
    fondo: { id: "f2", codigo: "FND-PAC-02", nombre: "Fondo Pacífico II", moneda: "USD" },
    nombre: "Residencial Magdalena",
    tipo: "TITULIZACION_FIJA",
    monto: new Prisma.Decimal("4200000.00"),
    moneda: "USD",
    estado: "EN_EVALUACION",
    etapa: "EVALUACION",
    proximaAccion: "Evaluación financiera",
    originadorNombre: "Inversiones Costa",
    itemsFormalizacion: [],
    expedienteFormalizacion: null,
    desembolso: null,
    actaVigente: null,
  });

  const servicio = crearServicioFormalizacion({
    repositorio: repo,
    almacenamiento,
    ahora: () => new Date("2026-12-22T18:00:00.000Z"),
  });

  return { servicio, repo, almacenamiento, fondos, cuentas, operaciones, documentos, auditorias };
}

const ADMIN: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  nombre: "Admin",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const INVERSIONES_F1: UsuarioAcceso = {
  id: "u-inv-f1",
  email: "inversiones@ejemplo.pe",
  nombre: "Inversiones",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f1", rol: "INVERSIONES" }],
};

const COMITE_F1: UsuarioAcceso = {
  id: "u-com-f1",
  email: "comite@ejemplo.pe",
  nombre: "Comité",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f1", rol: "COMITE" }],
};

const BACKOFFICE_F1: UsuarioAcceso = {
  id: "u-bo-f1",
  email: "backoffice@ejemplo.pe",
  nombre: "Backoffice",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f1", rol: "BACKOFFICE" }],
};

const INVERSIONISTA_F1: UsuarioAcceso = {
  id: "u-part-f1",
  email: "participe@ejemplo.pe",
  nombre: "Inversionista",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "f1", rol: "INVERSIONISTA" }],
};

const envOriginal = process.env.SEGUNDO_FACTOR_OBLIGATORIO;
afterEach(() => {
  if (envOriginal === undefined) {
    delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
  } else {
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = envOriginal;
  }
});

describe("Plantillas y etiquetas de formalización", () => {
  it("define los checklists exactos para los cuatro tipos de operación", () => {
    const prestamo = obtenerPlantillaFormalizacion("PRESTAMO");
    expect(prestamo).toHaveLength(7);
    expect(prestamo.map((i) => i.nombre)).toEqual([
      "Term sheet",
      "Contrato de mutuo",
      "Pagaré y acuerdo de llenado",
      "Constitución de hipoteca o garantía mobiliaria",
      "Fideicomiso de flujos (si aplica)",
      "Póliza de seguro endosada al fondo",
      "Vigencias de poder de firmantes",
    ]);
    expect(prestamo[4].esOpcional).toBe(true);
    expect(prestamo.filter((i) => i.esOpcional)).toHaveLength(1);

    const cascada = obtenerPlantillaFormalizacion("TITULIZACION_VARIABLE_CASCADA");
    expect(cascada).toHaveLength(8);
    expect(cascada[6].nombre).toBe("Reglamento de la cascada de pagos");
    expect(cascada[7].nombre).toBe("Emisión de certificados de participación");

    const pura = obtenerPlantillaFormalizacion("TITULIZACION_VARIABLE_PURA");
    expect(pura).toHaveLength(8);
    expect(pura[6].nombre).toBe("Política de distribución de utilidad a prorrata");
    expect(pura[7].nombre).toBe("Emisión de certificados de participación");

    const fija = obtenerPlantillaFormalizacion("TITULIZACION_FIJA");
    expect(fija).toHaveLength(10);
    expect(fija.slice(6).map((i) => i.nombre)).toEqual([
      "Contrato de emisión y prospecto del bono",
      "Cronograma de cupones y amortización",
      "Resguardos financieros (covenants) y garantías",
      "Emisión y registro de los bonos",
    ]);

    // Los 6 ítems comunes coinciden en los tres tipos de titulización
    expect(cascada.slice(0, 6)).toEqual(pura.slice(0, 6));
    expect(cascada.slice(0, 6)).toEqual(fija.slice(0, 6));
  });

  it("mantiene etiquetas exactas del mockup y lenguaje sin términos prohibidos", () => {
    expect(ETIQUETA_VIA_FORMALIZACION).toEqual({
      NOTARIAL: "Notaría",
      NOTARIAL_SUNARP: "Notaría + SUNARP",
      FIRMA_ELECTRONICA: "Firma electrónica",
      CARGA_PLATAFORMA: "Carga en plataforma",
      PLATAFORMA: "Plataforma",
      SUNAT_BANCO: "SUNAT y banco",
      REGISTRO_TITULIZADORA: "Registro de la titulizadora",
    });

    expect(ETIQUETA_ESTADO_FORMALIZACION).toEqual({
      BORRADOR: "Borrador",
      PENDIENTE: "Pendiente",
      EN_FIRMA: "En firma",
      FIRMADO: "Firmado",
      NO_APLICA: "No aplica",
    });

    const textos = Object.values(DESCRIPCION_TIPO_OPERACION_FORMALIZACION).join(" ").toLowerCase();
    for (const prohibido of [
      "fondos privados",
      "fondo privado",
      "no supervisado",
      "oferta privada",
      "rentabilidad garantizada",
      "sin riesgo",
      "inversión segura",
      "asamblea",
      "factoring",
      "!",
    ]) {
      expect(textos).not.toContain(prohibido);
    }
  });
});

describe("Servicio de formalización y desembolso", () => {
  it("inicializa checklist idempotentemente y sincroniza cambio de tipo solo sin avances", async () => {
    const { servicio, operaciones } = crearEscenarioBase();

    const vista1 = await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");
    expect(vista1.items).toHaveLength(7);
    expect(vista1.progreso.todosCompletos).toBe(false);

    // Segunda lectura no duplica ítems
    const vista2 = await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");
    expect(vista2.items).toHaveLength(7);

    // Si cambia el tipo antes de firmar/subir, se reemplaza limpiamente
    operaciones.get("op-prestamo")!.tipo = "TITULIZACION_VARIABLE_CASCADA";
    const vista3 = await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");
    expect(vista3.items).toHaveLength(8);
    expect(vista3.alertaCambioTipo).toBeNull();

    // Si ya hay avance y vuelve a cambiar el tipo, conserva los ítems y avisa
    await servicio.actualizarItemFormalizacion(INVERSIONES_F1, vista3.items[0].id, {
      estado: "FIRMADO",
    });
    operaciones.get("op-prestamo")!.tipo = "PRESTAMO";
    const vista4 = await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");
    expect(vista4.items).toHaveLength(8);
    expect(vista4.alertaCambioTipo).toBeTruthy();
  });

  it("permite NO_APLICA solo en ítems opcionales y rechaza en obligatorios", async () => {
    const { servicio } = crearEscenarioBase();
    const vista = await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");
    const obligatorio = vista.items.find((i) => !i.esOpcional)!;
    const opcional = vista.items.find((i) => i.esOpcional)!;

    await expect(
      servicio.actualizarItemFormalizacion(INVERSIONES_F1, obligatorio.id, { estado: "NO_APLICA" }),
    ).rejects.toMatchObject({ statusHttp: 400, codigo: "NO_APLICA_OBLIGATORIO" });

    const actualizada = await servicio.actualizarItemFormalizacion(INVERSIONES_F1, opcional.id, {
      estado: "NO_APLICA",
      notas: "Operación no requiere fideicomiso de flujos.",
    });
    expect(actualizada.items.find((i) => i.id === opcional.id)?.estado).toBe("NO_APLICA");
    expect(actualizada.progreso.opcionalesNoAplica).toBe(1);
    expect(actualizada.progreso.completos).toBe(1);
  });

  it("guarda cita de notaría y gestiona subida/descarga segura de documentos con AuditLog", async () => {
    const { servicio, documentos, auditorias } = crearEscenarioBase();
    await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");

    const conCita = await servicio.programarCitaNotaria(INVERSIONES_F1, "op-prestamo", {
      notariaNombre: "Notaría Paino",
      citaNotariaFecha: "2027-01-08T10:00",
      citaNotariaFirmantes: "Representantes legales de Lockbridge y Metrópoli SAC",
      citaNotariaNotas: "Llevar vigencias originales.",
    });
    expect(conCita.expediente?.notariaNombre).toBe("Notaría Paino");
    expect(conCita.expediente?.citaNotariaFecha).toBe("2027-01-08T15:00:00.000Z");

    const itemMutuo = conCita.items[1];
    // Rechaza HTML
    await expect(
      servicio.subirDocumentoItemFormalizacion(INVERSIONES_F1, itemMutuo.id, {
        nombreArchivo: "malicioso.html",
        mimeType: "text/html",
        contenido: Buffer.from("<script>alert(1)</script>"),
      }),
    ).rejects.toMatchObject({ statusHttp: 415 });

    // Sube PDF v1 y luego reemplaza por v2
    const pdf = Buffer.from("%PDF-1.4\nmutuo\n%%EOF");
    const conDoc1 = await servicio.subirDocumentoItemFormalizacion(INVERSIONES_F1, itemMutuo.id, {
      nombreArchivo: "mutuo-m8.pdf",
      mimeType: "application/pdf",
      contenido: pdf,
    });
    const doc1 = conDoc1.items[1].documento!;
    expect(doc1.version).toBe(1);
    expect(documentos.get(doc1.id)?.documento.visibleParaInversionistas).toBe(false);

    const conDoc2 = await servicio.subirDocumentoItemFormalizacion(INVERSIONES_F1, itemMutuo.id, {
      nombreArchivo: "mutuo-m8-firmado.pdf",
      mimeType: "application/pdf",
      contenido: pdf,
    });
    expect(conDoc2.items[1].documento?.version).toBe(2);

    const descarga = await servicio.descargarDocumentoFormalizacion(COMITE_F1, doc1.id);
    expect(descarga.bytes.equals(pdf)).toBe(true);

    const acciones = auditorias.map((a) => a.action);
    expect(acciones).toContain("FORMALIZACION_CITA_NOTARIA_GUARDADA");
    expect(acciones).toContain("FORMALIZACION_ITEM_DOCUMENTO_SUBIDO");
    expect(acciones).toContain("FORMALIZACION_DOCUMENTO_DESCARGADO");
  });

  it("bloquea desembolso si falta 1 ítem, valida Decimal y moneda, y transiciona a En supervisión", async () => {
    const { servicio, operaciones, auditorias } = crearEscenarioBase();
    const vista = await servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-prestamo");

    // Firmar todos excepto el último obligatorio
    const obligatorios = vista.items.filter((i) => !i.esOpcional);
    const opcional = vista.items.find((i) => i.esOpcional)!;

    for (let i = 0; i < obligatorios.length - 1; i += 1) {
      await servicio.actualizarItemFormalizacion(INVERSIONES_F1, obligatorios[i].id, {
        estado: "FIRMADO",
      });
    }
    await servicio.actualizarItemFormalizacion(INVERSIONES_F1, opcional.id, {
      estado: "NO_APLICA",
    });

    // Falta 1 ítem obligatorio -> 409
    await expect(
      servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
        cuentaFondoId: "cta-f1-pen",
        fecha: "2027-01-10",
        monto: "1100000.00",
        moneda: "PEN",
      }),
    ).rejects.toMatchObject({ statusHttp: 409, codigo: "CHECKLIST_INCOMPLETO" });

    // Completar el último obligatorio
    await servicio.actualizarItemFormalizacion(
      INVERSIONES_F1,
      obligatorios[obligatorios.length - 1].id,
      { estado: "FIRMADO" },
    );

    // Rechazar montos inválidos
    for (const montoInvalido of ["0", "-50.00", "100.123", "abc", "1e5"]) {
      await expect(
        servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
          cuentaFondoId: "cta-f1-pen",
          fecha: "2027-01-10",
          monto: montoInvalido,
          moneda: "PEN",
        }),
      ).rejects.toMatchObject({ statusHttp: 400, codigo: "MONTO_INVALIDO" });
    }

    // Rechazar cuenta de otro fondo
    await expect(
      servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
        cuentaFondoId: "cta-f2-usd",
        fecha: "2027-01-10",
        monto: "1100000.00",
        moneda: "PEN",
      }),
    ).rejects.toMatchObject({ statusHttp: 400, codigo: "CUENTA_OTRO_FONDO" });

    // Rechazar moneda de cuenta distinta
    await expect(
      servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
        cuentaFondoId: "cta-f1-usd",
        fecha: "2027-01-10",
        monto: "1100000.00",
        moneda: "PEN",
      }),
    ).rejects.toMatchObject({ statusHttp: 400, codigo: "MONEDA_CUENTA_DISTINTA" });

    // Rechazar moneda distinta a la operación
    await expect(
      servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
        cuentaFondoId: "cta-f1-usd",
        fecha: "2027-01-10",
        monto: "1100000.00",
        moneda: "USD",
      }),
    ).rejects.toMatchObject({ statusHttp: 400, codigo: "MONEDA_OPERACION_DISTINTA" });

    // Registrar desembolso válido
    const final = await servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
      cuentaFondoId: "cta-f1-pen",
      fecha: "2027-01-10",
      monto: "1100000.50",
      moneda: "PEN",
      referenciaBancaria: "BCP-99881",
      notas: "Desembolso único contra testimonio.",
    });

    expect(final.desembolso?.monto).toBe("1100000.50");
    expect(final.desembolso?.moneda).toBe("PEN");
    expect(final.operacion.etapa).toBe("DESEMBOLSADO");
    expect(final.operacion.estado).toBe("VIGENTE");
    expect(final.operacion.proximaAccion).toBe("En supervisión");
    expect(final.estadoSupervision).toBe("En supervisión");
    expect(final.puedeEditar).toBe(false);
    expect(operaciones.get("op-prestamo")?.etapa).toBe("DESEMBOLSADO");

    // No se puede desembolsar dos veces ni editar después
    await expect(
      servicio.registrarDesembolso(INVERSIONES_F1, "op-prestamo", {
        cuentaFondoId: "cta-f1-pen",
        fecha: "2027-01-11",
        monto: "1100000.50",
        moneda: "PEN",
      }),
    ).rejects.toMatchObject({ statusHttp: 409 });

    await expect(
      servicio.actualizarItemFormalizacion(INVERSIONES_F1, obligatorios[0].id, {
        estado: "PENDIENTE",
      }),
    ).rejects.toMatchObject({ statusHttp: 409, codigo: "YA_DESEMBOLSADO" });

    expect(auditorias.some((a) => a.action === "DESEMBOLSO_REGISTRADO")).toBe(true);
  });

  it("aplica guarda de prerrequisitos y permisos por rol incluyendo 2FA obligatorio", async () => {
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = "true";
    const { servicio, operaciones } = crearEscenarioBase();

    // Operación en EVALUACION: lectura permitida para ADMIN, edición bloqueada (409)
    const lecturaEval = await servicio.obtenerVistaFormalizacionOperacion(ADMIN, "op-bono");
    expect(lecturaEval.habilitadaParaEditar).toBe(false);
    expect(lecturaEval.motivoSoloLectura).toContain("Formalización");
    await expect(
      servicio.actualizarItemFormalizacion(ADMIN, lecturaEval.items[0].id, { estado: "EN_FIRMA" }),
    ).rejects.toMatchObject({ statusHttp: 409, codigo: "ETAPA_NO_HABILITADA" });

    // Si cuenta con ActaComite aprobatoria, sí habilita edición
    operaciones.get("op-bono")!.actaVigente = {
      id: "acta-1",
      codigoActa: "ACTA-20261222-ABC",
      resultado: "APROBADO_CON_CONDICIONES",
      condiciones: "Tasación actualizada.",
      emitidaEn: new Date("2026-12-22T12:00:00.000Z"),
    };
    const conActa = await servicio.obtenerVistaFormalizacionOperacion(ADMIN, "op-bono");
    expect(conActa.puedeEditar).toBe(true);

    // INVERSIONISTA bloqueado (403)
    await expect(servicio.listarPanelFormalizacion(INVERSIONISTA_F1)).rejects.toMatchObject({
      statusHttp: 403,
    });
    await expect(
      servicio.obtenerVistaFormalizacionOperacion(INVERSIONISTA_F1, "op-prestamo"),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // INVERSIONES sin asignación al fondo f2 -> 403
    await expect(
      servicio.obtenerVistaFormalizacionOperacion(INVERSIONES_F1, "op-bono"),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // COMITE y BACKOFFICE: lectura sí, mutaciones 403
    const vistaComite = await servicio.obtenerVistaFormalizacionOperacion(COMITE_F1, "op-prestamo");
    expect(vistaComite.puedeEditar).toBe(false);
    await expect(
      servicio.actualizarItemFormalizacion(COMITE_F1, vistaComite.items[0].id, {
        estado: "FIRMADO",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    const vistaBo = await servicio.obtenerVistaFormalizacionOperacion(BACKOFFICE_F1, "op-prestamo");
    expect(vistaBo.puedeEditar).toBe(false);
    await expect(
      servicio.programarCitaNotaria(BACKOFFICE_F1, "op-prestamo", {
        notariaNombre: "Notaría Test",
        citaNotariaFecha: "2027-01-08T10:00",
        citaNotariaFirmantes: "Firmantes",
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // Usuario interno sin 2FA bloqueado cuando SEGUNDO_FACTOR_OBLIGATORIO=true
    const sin2fa: UsuarioAcceso = { ...INVERSIONES_F1, twoFactorEnabled: false };
    await expect(servicio.listarPanelFormalizacion(sin2fa)).rejects.toMatchObject({
      statusHttp: 403,
    });

    // Usuario Microsoft sin TOTP local sí puede ingresar
    const msUser: UsuarioAcceso = {
      ...INVERSIONES_F1,
      twoFactorEnabled: false,
      autenticadoConMicrosoft: true,
    };
    const panelMs = await servicio.listarPanelFormalizacion(msUser);
    expect(panelMs.fondos).toHaveLength(1);

    // Usuario con cambio de clave pendiente bloqueado
    const cambioClave: UsuarioAcceso = { ...ADMIN, requiereCambioClave: true };
    await expect(servicio.listarPanelFormalizacion(cambioClave)).rejects.toMatchObject({
      statusHttp: 403,
    });
  });

  it("evita que una operación sin fondo pueda editarse", async () => {
    const { servicio, operaciones } = crearEscenarioBase();
    operaciones.set("op-sin-fondo", {
      ...operaciones.get("op-prestamo")!,
      id: "op-sin-fondo",
      fondoId: null,
      fondo: null,
      itemsFormalizacion: [],
    });

    const vista = await servicio.obtenerVistaFormalizacionOperacion(ADMIN, "op-sin-fondo");
    expect(vista.puedeEditar).toBe(false);
    await expect(
      servicio.programarCitaNotaria(ADMIN, "op-sin-fondo", {
        notariaNombre: "Notaría",
        citaNotariaFecha: "2027-01-08T10:00",
        citaNotariaFirmantes: "Firmantes",
      }),
    ).rejects.toMatchObject({ statusHttp: 409, codigo: "SIN_FONDO" });
  });
});
