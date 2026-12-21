import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  ErrorOriginacion,
  NOMBRE_SIN_FONDO,
  PLANTILLA_SOLICITUD_INFORMACION,
  SIN_FONDO_ID,
  calcularDiasEnEtapa,
  construirBandejaRevision,
  esSoloLecturaOriginacion,
  estadoOperacionDesdeEtapa,
  normalizarFondoIdParam,
  parsearDecimalOpcional,
  parsearDecimalRequerido,
  parsearEnteroOpcional,
  puedeEditarFondoOriginacion,
  puedeVerFondoOriginacion,
  resumirOperacionesFondo,
  validarCorreoContacto,
  validarEstadoItemSolicitud,
  validarMonedaOriginacion,
  validarRatingInterno,
  validarRuc,
  validarTextoOpcional,
  validarTextoRequerido,
  validarTipoOperacion,
  type OperacionParaBandeja,
} from "../../lib/originacion";
import { ErrorDocumento } from "../documentos";
import type {
  ArchivoEvaluacionDTO,
  ArchivoEvaluacionRegistro,
  ArchivoSubidaInput,
  BandejaRevisionDTO,
  ContextoEquipoDTO,
  DependenciasOriginacion,
  DocumentoRegistro,
  EntradaActualizarResumen,
  EntradaCrearOperacion,
  EntradaCrearOriginador,
  EntradaGuardarEvaluacion,
  EntradaRevisarItem,
  FichaOperacionDTO,
  ItemSolicitudDTO,
  ItemSolicitudRegistro,
  OperacionListaItemDTO,
  OperacionRegistro,
  OriginadorDTO,
  RegistroAuditoriaOriginacion,
  ResumenFondoOriginacionDTO,
} from "./types";

function exigirAutenticado(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorOriginacion("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  return usuario;
}

function exigirAccesoPortalEquipo(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  const actor = exigirAutenticado(usuario);
  if (!puede(actor, "portal:equipo")) {
    throw new ErrorOriginacion(
      "No tienes permiso para acceder al portal del equipo.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function obtenerFondosIdsVisibles(actor: UsuarioAcceso): string[] | undefined {
  if (actor.rol === "ADMIN") {
    return undefined;
  }
  const ids = new Set<string>();
  for (const asignacion of actor.asignaciones) {
    if (puede(actor, "fondo:ver", asignacion.fondoId)) {
      ids.add(asignacion.fondoId);
    }
  }
  return Array.from(ids);
}

function decimalATexto(valor: Prisma.Decimal | null | undefined): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }
  return valor.toString();
}

function mapearDocumentoAdjunto(doc: DocumentoRegistro | null) {
  if (!doc) {
    return null;
  }
  return {
    id: doc.id,
    fondoId: doc.fondoId,
    nombre: doc.nombre,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    version: doc.version,
    hashSha256: doc.hashSha256,
    visibleParaInversionistas: doc.visibleParaInversionistas,
    createdAt: doc.createdAt.toISOString(),
  };
}

function mapearItemDTO(item: ItemSolicitudRegistro): ItemSolicitudDTO {
  return {
    id: item.id,
    operacionId: item.operacionId,
    orden: item.orden,
    bloque: item.bloque,
    item: item.item,
    solicitadoEn: item.solicitadoEn.toISOString(),
    entregadoEn: item.entregadoEn ? item.entregadoEn.toISOString() : null,
    revisor: item.revisor,
    estado: item.estado,
    observacion: item.observacion,
    documento: mapearDocumentoAdjunto(item.documento),
  };
}

function mapearArchivoDTO(archivo: ArchivoEvaluacionRegistro): ArchivoEvaluacionDTO {
  return {
    id: archivo.id,
    operacionId: archivo.operacionId,
    categoria: archivo.categoria,
    subidoPor: archivo.subidoPor,
    createdAt: archivo.createdAt.toISOString(),
    documento: mapearDocumentoAdjunto(archivo.documento)!,
  };
}

function mapearOperacionLista(
  op: OperacionRegistro,
  actor: UsuarioAcceso,
  ahora: Date,
): OperacionListaItemDTO {
  const { dias, alertaRetraso } = calcularDiasEnEtapa(op.etapa, op.etapaDesde, ahora);
  return {
    id: op.id,
    fondoId: op.fondoId,
    fondoNombre: op.fondo?.nombre ?? null,
    nombre: op.nombre,
    tipo: op.tipo,
    monto: op.monto.toFixed(2),
    moneda: op.moneda,
    estado: op.estado,
    etapa: op.etapa,
    etapaDesde: op.etapaDesde.toISOString(),
    diasEnEtapa: dias,
    alertaRetraso,
    proximaAccion: op.proximaAccion,
    originadorNombre: op.originador?.razonSocial ?? null,
    responsableId: op.responsableId,
    responsableNombre: op.responsable?.nombre ?? null,
    puedeEditar: puedeEditarFondoOriginacion(actor, op.fondoId),
  };
}

function mapearOperacionBandeja(op: OperacionRegistro): OperacionParaBandeja {
  return {
    id: op.id,
    nombre: op.nombre,
    fondoId: op.fondoId,
    fondoNombre: op.fondo?.nombre ?? null,
    etapa: op.etapa,
    etapaDesde: op.etapaDesde,
    proximaAccion: op.proximaAccion,
    responsableNombre: op.responsable?.nombre ?? null,
    items: op.itemsSolicitud.map((item) => ({
      id: item.id,
      bloque: item.bloque,
      item: item.item,
      estado: item.estado,
      solicitadoEn: item.solicitadoEn,
      entregadoEn: item.entregadoEn,
      revisor: item.revisor,
    })),
  };
}

function convertirErrorDocumento(error: unknown): never {
  if (error instanceof ErrorDocumento) {
    throw new ErrorOriginacion(error.message, error.codigo, error.statusHttp);
  }
  throw error;
}

export function crearServicioOriginacion(deps: DependenciasOriginacion) {
  const { repositorio, documentos } = deps;
  const reloj = deps.ahora ?? (() => new Date());

  return {
    async listarContextoEquipo(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<ContextoEquipoDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const fondosIds = obtenerFondosIdsVisibles(actor);
      const puedeVerSinFondo = puedeVerFondoOriginacion(actor, null);

      const [fondos, operacionesVisibles, equipoUsuarios, originadores] = await Promise.all([
        repositorio.listarFondos(fondosIds),
        repositorio.listarOperaciones({
          fondosIds,
          incluirSinFondo: puedeVerSinFondo,
        }),
        repositorio.listarUsuariosEquipo(),
        repositorio.listarOriginadores(),
      ]);

      const activasPorFondo = new Map<string, number>();
      let cantidadSinFondo = 0;

      for (const op of operacionesVisibles) {
        if (op.fondoId === null) {
          if (op.etapa !== "DESEMBOLSADO") {
            cantidadSinFondo += 1;
          }
          continue;
        }
        if (op.etapa !== "DESEMBOLSADO") {
          activasPorFondo.set(op.fondoId, (activasPorFondo.get(op.fondoId) ?? 0) + 1);
        }
      }

      const bandeja = construirBandejaRevision(operacionesVisibles.map(mapearOperacionBandeja));

      return {
        usuario: {
          id: actor.id,
          nombre: actor.nombre ?? actor.email ?? "Equipo Lockbridge",
          email: actor.email ?? "",
          rol: actor.rol,
          soloLectura: esSoloLecturaOriginacion(actor),
        },
        fondos: fondos.map((f) => ({
          id: f.id,
          codigo: f.codigo,
          nombre: f.nombre,
          moneda: f.moneda,
          estado: f.estado,
          operacionesActivas: activasPorFondo.get(f.id) ?? 0,
        })),
        cantidadSinFondo,
        puedeVerSinFondo,
        totalBandeja: bandeja.length,
        equipoUsuarios,
        originadores,
      };
    },

    async obtenerResumenFondoOriginacion(
      usuario: UsuarioAcceso | null | undefined,
      fondoParam?: string | null,
    ): Promise<ResumenFondoOriginacionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const ahora = reloj();
      const esSinFondo = fondoParam === SIN_FONDO_ID;
      let fondoIdObjetivo: string | null = null;

      if (esSinFondo) {
        if (!puedeVerFondoOriginacion(actor, null)) {
          throw new ErrorOriginacion(
            "No tienes permiso para ver las operaciones sin fondo asignado.",
            "SIN_PERMISO",
            403,
          );
        }
        fondoIdObjetivo = null;
      } else if (fondoParam && fondoParam.trim().length > 0) {
        fondoIdObjetivo = fondoParam.trim();
        if (!puedeVerFondoOriginacion(actor, fondoIdObjetivo)) {
          throw new ErrorOriginacion(
            "No tienes permiso para ver las operaciones de este fondo.",
            "SIN_PERMISO",
            403,
          );
        }
      } else {
        const fondosIds = obtenerFondosIdsVisibles(actor);
        const fondos = await repositorio.listarFondos(fondosIds);
        if (fondos.length > 0) {
          fondoIdObjetivo = fondos[0]!.id;
        } else if (puedeVerFondoOriginacion(actor, null)) {
          fondoIdObjetivo = null;
        } else {
          return {
            fondo: {
              id: null,
              codigo: "SIN-FONDO",
              nombre: "Sin fondos asignados",
              moneda: null,
              estado: "ACTIVO",
              esSinFondo: false,
            },
            puedeEditar: false,
            kpis: {
              totalOperaciones: 0,
              cantidadProspectos: 0,
              cantidadEvaluacionYComite: 0,
              cantidadFormalizacion: 0,
              cantidadDesembolsado: 0,
              desembolsado: "0.00",
              enFormalizacion: "0.00",
              enEvaluacionYComite: "0.00",
              prospectos: "0.00",
              totalRegistrado: "0.00",
              monedaBase: "USD",
              multimoneda: false,
            },
            operaciones: [],
            pendientesFondo: [],
          };
        }
      }

      if (fondoIdObjetivo === null) {
        const operaciones = await repositorio.listarOperaciones({ fondoId: null });
        const resumen = resumirOperacionesFondo(
          operaciones.map((o) => ({ etapa: o.etapa, monto: o.monto, moneda: o.moneda })),
          null,
        );
        const pendientesFondo = construirBandejaRevision(operaciones.map(mapearOperacionBandeja));

        return {
          fondo: {
            id: null,
            codigo: "SIN-FONDO",
            nombre: NOMBRE_SIN_FONDO,
            moneda: null,
            estado: "PROSPECTO",
            esSinFondo: true,
          },
          puedeEditar: puedeEditarFondoOriginacion(actor, null),
          kpis: {
            totalOperaciones: resumen.totalOperaciones,
            cantidadProspectos: resumen.cantidadProspectos,
            cantidadEvaluacionYComite: resumen.cantidadEvaluacionYComite,
            cantidadFormalizacion: resumen.cantidadFormalizacion,
            cantidadDesembolsado: resumen.cantidadDesembolsado,
            desembolsado: resumen.desembolsado.toFixed(2),
            enFormalizacion: resumen.enFormalizacion.toFixed(2),
            enEvaluacionYComite: resumen.enEvaluacionYComite.toFixed(2),
            prospectos: resumen.prospectos.toFixed(2),
            totalRegistrado: resumen.totalRegistrado.toFixed(2),
            monedaBase: resumen.monedaBase,
            multimoneda: resumen.multimoneda,
          },
          operaciones: operaciones.map((op) => mapearOperacionLista(op, actor, ahora)),
          pendientesFondo,
        };
      }

      const fondo = await repositorio.obtenerFondoPorId(fondoIdObjetivo);
      if (!fondo) {
        throw new ErrorOriginacion("El fondo seleccionado no existe.", "FONDO_NO_ENCONTRADO", 404);
      }

      const operaciones = await repositorio.listarOperaciones({ fondoId: fondo.id });
      const resumen = resumirOperacionesFondo(
        operaciones.map((o) => ({ etapa: o.etapa, monto: o.monto, moneda: o.moneda })),
        fondo.moneda,
      );
      const pendientesFondo = construirBandejaRevision(operaciones.map(mapearOperacionBandeja));

      return {
        fondo: {
          id: fondo.id,
          codigo: fondo.codigo,
          nombre: fondo.nombre,
          moneda: fondo.moneda,
          estado: fondo.estado,
          esSinFondo: false,
        },
        puedeEditar: puedeEditarFondoOriginacion(actor, fondo.id),
        kpis: {
          totalOperaciones: resumen.totalOperaciones,
          cantidadProspectos: resumen.cantidadProspectos,
          cantidadEvaluacionYComite: resumen.cantidadEvaluacionYComite,
          cantidadFormalizacion: resumen.cantidadFormalizacion,
          cantidadDesembolsado: resumen.cantidadDesembolsado,
          desembolsado: resumen.desembolsado.toFixed(2),
          enFormalizacion: resumen.enFormalizacion.toFixed(2),
          enEvaluacionYComite: resumen.enEvaluacionYComite.toFixed(2),
          prospectos: resumen.prospectos.toFixed(2),
          totalRegistrado: resumen.totalRegistrado.toFixed(2),
          monedaBase: resumen.monedaBase,
          multimoneda: resumen.multimoneda,
        },
        operaciones: operaciones.map((op) => mapearOperacionLista(op, actor, ahora)),
        pendientesFondo,
      };
    },

    async listarBandejaOriginacion(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<BandejaRevisionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const fondosIds = obtenerFondosIdsVisibles(actor);
      const incluirSinFondo = puedeVerFondoOriginacion(actor, null);

      const operaciones = await repositorio.listarOperaciones({
        fondosIds,
        incluirSinFondo,
      });
      const elementos = construirBandejaRevision(operaciones.map(mapearOperacionBandeja));

      return {
        total: elementos.length,
        elementos,
      };
    },

    async obtenerFichaOperacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
    ): Promise<FichaOperacionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const ahora = reloj();
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorOriginacion(
          "La operación solicitada no existe.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      if (!puedeVerFondoOriginacion(actor, op.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para acceder a esta operación.",
          "SIN_PERMISO",
          403,
        );
      }

      const items =
        op.itemsSolicitud.length > 0
          ? op.itemsSolicitud
          : await repositorio.crearItemsSolicitudSiFaltan(op.id, PLANTILLA_SOLICITUD_INFORMACION);

      const [hermanas, bitacora] = await Promise.all([
        repositorio.listarOperaciones({ fondoId: op.fondoId }),
        repositorio.listarBitacoraOperacion(op.id),
      ]);

      const posicionIdx = hermanas.findIndex((item) => item.id === op.id);
      const posicion = posicionIdx >= 0 ? posicionIdx + 1 : 1;
      const anteriorId = posicionIdx > 0 ? hermanas[posicionIdx - 1]!.id : null;
      const siguienteId =
        posicionIdx >= 0 && posicionIdx < hermanas.length - 1
          ? hermanas[posicionIdx + 1]!.id
          : null;

      const { dias, alertaRetraso } = calcularDiasEnEtapa(op.etapa, op.etapaDesde, ahora);

      return {
        operacion: {
          id: op.id,
          fondoId: op.fondoId,
          fondoNombre: op.fondo?.nombre ?? NOMBRE_SIN_FONDO,
          fondoCodigo: op.fondo?.codigo ?? "SIN-FONDO",
          nombre: op.nombre,
          tipo: op.tipo,
          monto: op.monto.toFixed(2),
          moneda: op.moneda,
          estado: op.estado,
          etapa: op.etapa,
          etapaDesde: op.etapaDesde.toISOString(),
          diasEnEtapa: dias,
          alertaRetraso,
          proximaAccion: op.proximaAccion,
          garantiaResumen: op.garantiaResumen,
          plazoMeses: op.plazoMeses,
          tasaAnual: decimalATexto(op.tasaAnual),
          tirProyecto: decimalATexto(op.tirProyecto),
          vanProyecto: decimalATexto(op.vanProyecto),
          ltv: decimalATexto(op.ltv),
          coberturaDeuda: decimalATexto(op.coberturaDeuda),
          preventaMinima: decimalATexto(op.preventaMinima),
          ratingInterno: op.ratingInterno,
          originador: op.originador,
          responsable: op.responsable,
          createdAt: op.createdAt.toISOString(),
          updatedAt: op.updatedAt.toISOString(),
        },
        puedeEditar: puedeEditarFondoOriginacion(actor, op.fondoId),
        navegacionFondo: {
          fondoParam: op.fondoId ?? SIN_FONDO_ID,
          posicion,
          total: Math.max(hermanas.length, 1),
          anteriorId,
          siguienteId,
          operaciones: hermanas.map((h) => mapearOperacionLista(h, actor, ahora)),
        },
        itemsSolicitud: items.map(mapearItemDTO),
        archivosEvaluacion: op.archivosEvaluacion.map(mapearArchivoDTO),
        bitacora,
      };
    },

    async crearOriginador(
      usuario: UsuarioAcceso | null | undefined,
      input: EntradaCrearOriginador,
      ipAddress?: string | null,
    ): Promise<OriginadorDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      if (actor.rol !== "ADMIN" && actor.rol !== "INVERSIONES") {
        throw new ErrorOriginacion(
          "No tienes permiso para registrar originadores.",
          "SIN_PERMISO",
          403,
        );
      }

      const razonSocial = validarTextoRequerido(input.razonSocial, "la razón social", 2, 160);
      const ruc = validarRuc(input.ruc);
      const contactoNombre = validarTextoRequerido(
        input.contactoNombre,
        "el nombre del contacto",
        2,
        120,
      );
      const contactoCorreo = validarCorreoContacto(input.contactoCorreo);
      const contactoTelefono = validarTextoOpcional(input.contactoTelefono, "El teléfono", 40);

      const existente = await repositorio.obtenerOriginadorPorRuc(ruc);
      if (existente) {
        throw new ErrorOriginacion(
          `Ya existe un originador registrado con el RUC ${ruc}.`,
          "ORIGINADOR_DUPLICADO",
          409,
        );
      }

      return repositorio.crearOriginadorConAuditoria(
        {
          razonSocial,
          ruc,
          contactoNombre,
          contactoCorreo,
          contactoTelefono,
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "ORIGINADOR_CREADO",
          entityType: "originador",
          metadata: { razonSocial, ruc },
          ipAddress: ipAddress ?? null,
        },
      );
    },

    async crearOperacion(
      usuario: UsuarioAcceso | null | undefined,
      input: EntradaCrearOperacion,
      ipAddress?: string | null,
    ): Promise<{ id: string; fondoId: string | null }> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const fondoId = normalizarFondoIdParam(input.fondoId);

      if (!puedeEditarFondoOriginacion(actor, fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para crear operaciones en este fondo.",
          "SIN_PERMISO",
          403,
        );
      }

      if (fondoId !== null) {
        const fondo = await repositorio.obtenerFondoPorId(fondoId);
        if (!fondo) {
          throw new ErrorOriginacion(
            "El fondo seleccionado no existe.",
            "FONDO_NO_ENCONTRADO",
            404,
          );
        }
      }

      const nombre = validarTextoRequerido(input.nombre, "el nombre de la operación", 3, 160);
      const tipo = validarTipoOperacion(input.tipo);
      const monto = parsearDecimalRequerido(input.monto, "el monto");
      const moneda = validarMonedaOriginacion(input.moneda);
      const proximaAccion = validarTextoOpcional(input.proximaAccion, "La próxima acción", 240);
      const garantiaResumen = validarTextoOpcional(
        input.garantiaResumen,
        "El resumen de garantías",
        300,
      );
      const plazoMeses = parsearEnteroOpcional(input.plazoMeses, "El plazo en meses");
      const tasaAnual = parsearDecimalOpcional(input.tasaAnual, "La tasa anual", { max: 200 });

      let responsableId: string | null = null;
      if (input.responsableId && input.responsableId.trim()) {
        const responsable = await repositorio.obtenerUsuarioPorId(input.responsableId.trim());
        if (!responsable) {
          throw new ErrorOriginacion(
            "El responsable seleccionado no existe.",
            "RESPONSABLE_NO_ENCONTRADO",
            400,
          );
        }
        responsableId = responsable.id;
      }

      let originadorId: string | null = null;
      let nuevoOriginador: Omit<OriginadorDTO, "id"> | null = null;

      if (input.nuevoOriginador) {
        const razonSocial = validarTextoRequerido(
          input.nuevoOriginador.razonSocial,
          "la razón social",
          2,
          160,
        );
        const ruc = validarRuc(input.nuevoOriginador.ruc);
        const contactoNombre = validarTextoRequerido(
          input.nuevoOriginador.contactoNombre,
          "el nombre del contacto",
          2,
          120,
        );
        const contactoCorreo = validarCorreoContacto(input.nuevoOriginador.contactoCorreo);
        const contactoTelefono = validarTextoOpcional(
          input.nuevoOriginador.contactoTelefono,
          "El teléfono",
          40,
        );
        const existente = await repositorio.obtenerOriginadorPorRuc(ruc);
        if (existente) {
          throw new ErrorOriginacion(
            `Ya existe un originador registrado con el RUC ${ruc}. Selecciónalo de la lista.`,
            "ORIGINADOR_DUPLICADO",
            409,
          );
        }
        nuevoOriginador = {
          razonSocial,
          ruc,
          contactoNombre,
          contactoCorreo,
          contactoTelefono,
        };
      } else if (input.originadorId && input.originadorId.trim()) {
        const orig = await repositorio.obtenerOriginadorPorId(input.originadorId.trim());
        if (!orig) {
          throw new ErrorOriginacion(
            "El originador seleccionado no existe.",
            "ORIGINADOR_NO_ENCONTRADO",
            400,
          );
        }
        originadorId = orig.id;
      } else {
        throw new ErrorOriginacion(
          "Selecciona un originador existente o registra uno nuevo.",
          "ORIGINADOR_REQUERIDO",
          400,
        );
      }

      const ahora = reloj();
      const creada = await repositorio.crearOperacionConAuditoria({
        operacion: {
          fondoId,
          nombre,
          tipo,
          monto,
          moneda,
          estado: "EN_EVALUACION",
          originadorId,
          etapa: "PROSPECTO",
          etapaDesde: ahora,
          responsableId,
          proximaAccion: proximaAccion ?? "Solicitar información inicial de la empresa",
          garantiaResumen,
          plazoMeses,
          tasaAnual,
        },
        nuevoOriginador,
        items: PLANTILLA_SOLICITUD_INFORMACION,
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "OPERACION_CREADA",
          entityType: "operacion",
          metadata: {
            fondoId,
            nombre,
            tipo,
            monto: monto.toFixed(2),
            moneda,
            responsableId,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      return { id: creada.id, fondoId: creada.fondoId };
    },

    async actualizarResumenOperacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaActualizarResumen,
      ipAddress?: string | null,
    ): Promise<FichaOperacionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const actual = await repositorio.obtenerOperacionPorId(operacionId);
      if (!actual) {
        throw new ErrorOriginacion(
          "La operación solicitada no existe.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      if (!puedeEditarFondoOriginacion(actor, actual.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para editar esta operación.",
          "SIN_PERMISO",
          403,
        );
      }

      const cambios: Parameters<typeof repositorio.actualizarOperacionConAuditoria>[1] = {};
      const camposCambiados: string[] = [];
      let nuevoFondoId = actual.fondoId;

      if (input.fondoId !== undefined) {
        nuevoFondoId = normalizarFondoIdParam(input.fondoId);
        if (nuevoFondoId !== actual.fondoId) {
          if (!puedeEditarFondoOriginacion(actor, nuevoFondoId)) {
            throw new ErrorOriginacion(
              "No tienes permiso para asignar operaciones al fondo seleccionado.",
              "SIN_PERMISO",
              403,
            );
          }
          if (nuevoFondoId !== null) {
            const fondoDestino = await repositorio.obtenerFondoPorId(nuevoFondoId);
            if (!fondoDestino) {
              throw new ErrorOriginacion(
                "El fondo destino seleccionado no existe.",
                "FONDO_NO_ENCONTRADO",
                404,
              );
            }
          }
          cambios.fondoId = nuevoFondoId;
          camposCambiados.push("fondoId");
        }
      }

      if (input.nombre !== undefined) {
        cambios.nombre = validarTextoRequerido(input.nombre, "el nombre de la operación", 3, 160);
        camposCambiados.push("nombre");
      }
      if (input.tipo !== undefined) {
        cambios.tipo = validarTipoOperacion(input.tipo);
        camposCambiados.push("tipo");
      }
      if (input.monto !== undefined) {
        cambios.monto = parsearDecimalRequerido(input.monto, "el monto");
        camposCambiados.push("monto");
      }
      if (input.moneda !== undefined) {
        cambios.moneda = validarMonedaOriginacion(input.moneda);
        camposCambiados.push("moneda");
      }
      if (input.originadorId !== undefined) {
        const oid = input.originadorId?.trim() || null;
        if (oid) {
          const orig = await repositorio.obtenerOriginadorPorId(oid);
          if (!orig) {
            throw new ErrorOriginacion(
              "El originador seleccionado no existe.",
              "ORIGINADOR_NO_ENCONTRADO",
              400,
            );
          }
        }
        cambios.originadorId = oid;
        camposCambiados.push("originadorId");
      }
      if (input.responsableId !== undefined) {
        const rid = input.responsableId?.trim() || null;
        if (rid) {
          const resp = await repositorio.obtenerUsuarioPorId(rid);
          if (!resp) {
            throw new ErrorOriginacion(
              "El responsable seleccionado no existe.",
              "RESPONSABLE_NO_ENCONTRADO",
              400,
            );
          }
        }
        cambios.responsableId = rid;
        camposCambiados.push("responsableId");
      }
      if (input.proximaAccion !== undefined) {
        cambios.proximaAccion = validarTextoOpcional(input.proximaAccion, "La próxima acción", 240);
        camposCambiados.push("proximaAccion");
      }
      if (input.garantiaResumen !== undefined) {
        cambios.garantiaResumen = validarTextoOpcional(
          input.garantiaResumen,
          "El resumen de garantías",
          300,
        );
        camposCambiados.push("garantiaResumen");
      }
      if (input.plazoMeses !== undefined) {
        cambios.plazoMeses = parsearEnteroOpcional(input.plazoMeses, "El plazo en meses");
        camposCambiados.push("plazoMeses");
      }
      if (input.tasaAnual !== undefined) {
        cambios.tasaAnual = parsearDecimalOpcional(input.tasaAnual, "La tasa anual", { max: 200 });
        camposCambiados.push("tasaAnual");
      }

      if (camposCambiados.length === 0) {
        return this.obtenerFichaOperacion(actor, operacionId);
      }

      const auditorias: RegistroAuditoriaOriginacion[] = [
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "OPERACION_ACTUALIZADA",
          entityType: "operacion",
          entityId: operacionId,
          metadata: {
            operacionId,
            campos: camposCambiados,
            fondoId: nuevoFondoId,
          },
          ipAddress: ipAddress ?? null,
        },
      ];

      if (nuevoFondoId !== actual.fondoId) {
        auditorias.unshift({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "OPERACION_FONDO_ASIGNADO",
          entityType: "operacion",
          entityId: operacionId,
          metadata: {
            operacionId,
            fondoAnteriorId: actual.fondoId,
            fondoNuevoId: nuevoFondoId,
          },
          ipAddress: ipAddress ?? null,
        });
      }

      await repositorio.actualizarOperacionConAuditoria(operacionId, cambios, auditorias);
      return this.obtenerFichaOperacion(actor, operacionId);
    },

    async subirDocumentoItemSolicitud(
      usuario: UsuarioAcceso | null | undefined,
      itemId: string,
      archivo: ArchivoSubidaInput,
      ipAddress?: string | null,
    ): Promise<ItemSolicitudDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const registro = await repositorio.obtenerItemPorId(itemId);
      if (!registro) {
        throw new ErrorOriginacion("El ítem de solicitud no existe.", "ITEM_NO_ENCONTRADO", 404);
      }

      const op = registro.operacion;
      if (!puedeEditarFondoOriginacion(actor, op.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para adjuntar documentos en esta operación.",
          "SIN_PERMISO",
          403,
        );
      }
      if (op.fondoId === null) {
        throw new ErrorOriginacion(
          "Asigna un fondo destino a la operación antes de adjuntar documentos.",
          "FONDO_REQUERIDO_DOCUMENTO",
          400,
        );
      }

      let docSubido;
      try {
        if (registro.documento && registro.documento.fondoId === op.fondoId) {
          docSubido = await documentos.reemplazarDocumento(actor, registro.documento.id, {
            nombre: `${registro.item} · ${op.nombre}`,
            nombreArchivo: archivo.nombreArchivo,
            mimeType: archivo.mimeType,
            contenido: archivo.contenido,
            visibleParaInversionistas: false,
            ipAddress: ipAddress ?? null,
          });
        } else {
          const sufijo =
            registro.documento && registro.documento.fondoId !== op.fondoId
              ? `-${randomUUID().slice(0, 6)}`
              : "";
          docSubido = await documentos.subirDocumento(actor, {
            fondoId: op.fondoId,
            codigoDocumento: `sol-${op.id.slice(-10)}-item-${registro.orden}${sufijo}`,
            tipo: "OTRO",
            nombre: `${registro.item} · ${op.nombre}`,
            nombreArchivo: archivo.nombreArchivo,
            mimeType: archivo.mimeType,
            contenido: archivo.contenido,
            visibleParaInversionistas: false,
            ipAddress: ipAddress ?? null,
          });
        }
      } catch (error) {
        convertirErrorDocumento(error);
      }

      const ahora = reloj();
      const avanzar =
        op.etapa === "PROSPECTO"
          ? { operacionId: op.id, etapa: "INFORMACION" as const, etapaDesde: ahora }
          : null;

      const actualizado = await repositorio.actualizarItemConAuditoria(
        itemId,
        {
          documentoId: docSubido.id,
          entregadoEn: ahora,
          estado: "ENTREGADO",
          observacion: null,
        },
        avanzar,
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SOLICITUD_ITEM_DOCUMENTO_SUBIDO",
          entityType: "operacion",
          entityId: op.id,
          metadata: {
            operacionId: op.id,
            itemId,
            item: registro.item,
            documentoId: docSubido.id,
            version: docSubido.version,
          },
          ipAddress: ipAddress ?? null,
        },
      );

      return mapearItemDTO(actualizado);
    },

    async revisarItemSolicitud(
      usuario: UsuarioAcceso | null | undefined,
      itemId: string,
      input: EntradaRevisarItem,
      ipAddress?: string | null,
    ): Promise<ItemSolicitudDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const registro = await repositorio.obtenerItemPorId(itemId);
      if (!registro) {
        throw new ErrorOriginacion("El ítem de solicitud no existe.", "ITEM_NO_ENCONTRADO", 404);
      }

      const op = registro.operacion;
      if (!puedeEditarFondoOriginacion(actor, op.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para revisar ítems de esta operación.",
          "SIN_PERMISO",
          403,
        );
      }

      const estado = validarEstadoItemSolicitud(input.estado);
      const observacion = validarTextoOpcional(input.observacion, "La observación", 400);

      if (estado === "OBSERVADO" && !observacion) {
        throw new ErrorOriginacion(
          "Indica el motivo de la observación para que el equipo pueda subsanarla.",
          "OBSERVACION_REQUERIDA",
          400,
        );
      }

      const actualizado = await repositorio.actualizarItemConAuditoria(
        itemId,
        {
          estado,
          observacion: estado === "OBSERVADO" ? observacion : null,
        },
        null,
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SOLICITUD_ITEM_REVISADO",
          entityType: "operacion",
          entityId: op.id,
          metadata: {
            operacionId: op.id,
            itemId,
            item: registro.item,
            estadoAnterior: registro.estado,
            estadoNuevo: estado,
            observacion,
          },
          ipAddress: ipAddress ?? null,
        },
      );

      return mapearItemDTO(actualizado);
    },

    async guardarEvaluacionOperacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      input: EntradaGuardarEvaluacion,
      ipAddress?: string | null,
    ): Promise<FichaOperacionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorOriginacion(
          "La operación solicitada no existe.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      if (!puedeEditarFondoOriginacion(actor, op.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para editar la evaluación de esta operación.",
          "SIN_PERMISO",
          403,
        );
      }

      const tirProyecto = parsearDecimalOpcional(input.tirProyecto, "La TIR del proyecto", {
        permitirNegativo: true,
        max: 500,
      });
      const vanProyecto = parsearDecimalOpcional(input.vanProyecto, "El VAN del proyecto", {
        permitirNegativo: true,
      });
      const ltv = parsearDecimalOpcional(input.ltv, "El LTV", { max: 500 });
      const coberturaDeuda = parsearDecimalOpcional(input.coberturaDeuda, "La cobertura de deuda", {
        max: 100,
      });
      const preventaMinima = parsearDecimalOpcional(input.preventaMinima, "La preventa mínima", {
        max: 100,
      });
      const ratingInterno = validarRatingInterno(input.ratingInterno);
      const proximaAccion =
        input.proximaAccion !== undefined
          ? validarTextoOpcional(input.proximaAccion, "La próxima acción", 240)
          : op.proximaAccion;

      const ahora = reloj();
      const avanzarEtapa = op.etapa === "PROSPECTO" || op.etapa === "INFORMACION";

      await repositorio.actualizarOperacionConAuditoria(
        operacionId,
        {
          tirProyecto,
          vanProyecto,
          ltv,
          coberturaDeuda,
          preventaMinima,
          ratingInterno,
          proximaAccion,
          ...(avanzarEtapa ? { etapa: "EVALUACION" as const, etapaDesde: ahora } : {}),
        },
        [
          {
            actorId: actor.id,
            actorEmail: actor.email ?? null,
            action: "OPERACION_EVALUACION_GUARDADA",
            entityType: "operacion",
            entityId: operacionId,
            metadata: {
              operacionId,
              fondoId: op.fondoId,
              tirProyecto: decimalATexto(tirProyecto),
              vanProyecto: decimalATexto(vanProyecto),
              ltv: decimalATexto(ltv),
              coberturaDeuda: decimalATexto(coberturaDeuda),
              preventaMinima: decimalATexto(preventaMinima),
              ratingInterno,
            },
            ipAddress: ipAddress ?? null,
          },
        ],
      );

      return this.obtenerFichaOperacion(actor, operacionId);
    },

    async subirArchivoEvaluacion(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      categoriaInput: unknown,
      archivo: ArchivoSubidaInput,
      ipAddress?: string | null,
    ): Promise<ArchivoEvaluacionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorOriginacion(
          "La operación solicitada no existe.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      if (!puedeEditarFondoOriginacion(actor, op.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para subir archivos de evaluación en esta operación.",
          "SIN_PERMISO",
          403,
        );
      }
      if (op.fondoId === null) {
        throw new ErrorOriginacion(
          "Asigna un fondo destino a la operación antes de adjuntar archivos de evaluación.",
          "FONDO_REQUERIDO_DOCUMENTO",
          400,
        );
      }

      const categoria = validarTextoRequerido(categoriaInput, "la categoría del archivo", 2, 80);

      let docSubido;
      try {
        docSubido = await documentos.subirDocumento(actor, {
          fondoId: op.fondoId,
          codigoDocumento: `eval-${op.id.slice(-10)}-${randomUUID().slice(0, 8)}`,
          tipo: "REPORTE",
          nombre: `${categoria} · ${op.nombre}`,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          contenido: archivo.contenido,
          visibleParaInversionistas: false,
          ipAddress: ipAddress ?? null,
        });
      } catch (error) {
        convertirErrorDocumento(error);
      }

      const ahora = reloj();
      const avanzar =
        op.etapa === "PROSPECTO" || op.etapa === "INFORMACION"
          ? { operacionId: op.id, etapa: "EVALUACION" as const, etapaDesde: ahora }
          : null;

      const creado = await repositorio.crearArchivoEvaluacionConAuditoria(
        {
          operacionId: op.id,
          categoria,
          documentoId: docSubido.id,
          subidoPor: actor.nombre ?? actor.email ?? "Equipo de inversiones",
        },
        avanzar,
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "OPERACION_ARCHIVO_EVALUACION_SUBIDO",
          entityType: "operacion",
          entityId: op.id,
          metadata: {
            operacionId: op.id,
            categoria,
            documentoId: docSubido.id,
            nombreArchivo: docSubido.nombreArchivo,
          },
          ipAddress: ipAddress ?? null,
        },
      );

      return mapearArchivoDTO(creado);
    },

    async enviarOperacionAComite(
      usuario: UsuarioAcceso | null | undefined,
      operacionId: string,
      ipAddress?: string | null,
    ): Promise<FichaOperacionDTO> {
      const actor = exigirAccesoPortalEquipo(usuario);
      const op = await repositorio.obtenerOperacionPorId(operacionId);
      if (!op) {
        throw new ErrorOriginacion(
          "La operación solicitada no existe.",
          "OPERACION_NO_ENCONTRADA",
          404,
        );
      }

      if (!puedeEditarFondoOriginacion(actor, op.fondoId)) {
        throw new ErrorOriginacion(
          "No tienes permiso para enviar esta operación a comité.",
          "SIN_PERMISO",
          403,
        );
      }

      if (op.fondoId === null) {
        throw new ErrorOriginacion(
          "Asigna un fondo destino antes de enviar la operación a comité.",
          "FONDO_REQUERIDO_COMITE",
          400,
        );
      }

      if (op.etapa === "COMITE" || op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO") {
        throw new ErrorOriginacion(
          "La operación ya fue enviada a comité o se encuentra en una etapa posterior.",
          "ETAPA_INVALIDA_ENVIO",
          400,
        );
      }

      const ahora = reloj();
      await repositorio.actualizarOperacionConAuditoria(
        operacionId,
        {
          etapa: "COMITE",
          estado: estadoOperacionDesdeEtapa("COMITE"),
          etapaDesde: ahora,
          proximaAccion: "Revisar presentación en sesión de comité",
        },
        [
          {
            actorId: actor.id,
            actorEmail: actor.email ?? null,
            action: "OPERACION_ENVIADA_A_COMITE",
            entityType: "operacion",
            entityId: operacionId,
            metadata: {
              operacionId,
              fondoId: op.fondoId,
              etapaAnterior: op.etapa,
              etapaNueva: "COMITE",
            },
            ipAddress: ipAddress ?? null,
          },
        ],
      );

      return this.obtenerFichaOperacion(actor, operacionId);
    },

    async descargarDocumentoOperacion(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      ipAddress?: string | null,
    ) {
      const actor = exigirAccesoPortalEquipo(usuario);
      try {
        return await documentos.descargarDocumento(
          actor,
          documentoId,
          undefined,
          ipAddress ?? null,
        );
      } catch (error) {
        convertirErrorDocumento(error);
      }
    },
  };
}

export type ServicioOriginacion = ReturnType<typeof crearServicioOriginacion>;
