import { Prisma } from "@prisma/client";
import { debeConfigurarSegundoFactor, puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  ErrorValidacionFichaPublica,
  calcularComposicionFondo,
  calcularLtvOperacionCatalogo,
  calcularPromedioPonderadoDecimal,
  parsearPreguntasFrecuentes,
  validarEntradaFichaPublica,
  type EntradaGuardarFichaPublica,
} from "../../lib/catalogo";
import { calcularSha256 } from "../documentos/validacion";
import {
  ErrorAltaRequeridaCatalogo,
  ErrorAutenticacionCatalogo,
  ErrorCatalogoNoEncontrado,
  ErrorIntegridadCatalogo,
  ErrorPermisoCatalogo,
  ErrorValidacionCatalogo,
  type CatalogoInversionistaDTO,
  type CuotaCronogramaConsolidadoDTO,
  type DependenciasCatalogo,
  type FichaInversionistaResultadoDTO,
  type FichaPublicaBackofficeDTO,
  type FondoCatalogoResumenDTO,
  type FondoParaEdicionInterno,
  type FondoPublicadoInterno,
  type OperacionCatalogoDTO,
  type RegistroAuditoriaCatalogo,
  type ResultadoDescargaDocumentoCatalogo,
} from "./types";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

function exigirInversionistaActivo(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorAutenticacionCatalogo();
  }
  if (usuario.requiereCambioClave) {
    throw new ErrorPermisoCatalogo("Cambia tu contraseña temporal antes de continuar.");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    throw new ErrorPermisoCatalogo("Configura la verificación en dos pasos antes de continuar.");
  }
  if (!puede(usuario, "portal:inversionista")) {
    throw new ErrorPermisoCatalogo("Esta sección está disponible solo para inversionistas.");
  }
  return usuario;
}

function exigirAdministrarFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorAutenticacionCatalogo();
  }
  if (usuario.requiereCambioClave) {
    throw new ErrorPermisoCatalogo("Cambia tu contraseña temporal antes de continuar.");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    throw new ErrorPermisoCatalogo("Configura la verificación en dos pasos antes de continuar.");
  }
  const esGestor = usuario.rol === "ADMIN" || usuario.rol === "BACKOFFICE";
  if (!esGestor || !puede(usuario, "fondo:administrar", fondoId)) {
    throw new ErrorPermisoCatalogo("No tienes permiso para editar la ficha pública de este fondo.");
  }
  return usuario;
}

function mapearResumenFondo(item: FondoPublicadoInterno): FondoCatalogoResumenDTO {
  return {
    codigo: item.codigo,
    nombre: item.nombre,
    moneda: item.ficha.moneda,
    tipoRenta: item.tipoRenta,
    estado: item.estado,
    rentabilidadObjetivoPct: item.ficha.rentabilidadObjetivoPct,
    plazoMeses: item.ficha.plazoMeses,
    montoMinimo: item.ficha.montoMinimo,
    resumenCorto: item.ficha.resumenCorto,
    frecuenciaPagos: item.ficha.frecuenciaPagos,
  };
}

function mapearFichaBackoffice(fondo: FondoParaEdicionInterno): FichaPublicaBackofficeDTO {
  const f = fondo.fichaPublica;
  if (!f) {
    return {
      fondoId: fondo.id,
      fondoCodigo: fondo.codigo,
      fondoNombre: fondo.nombre,
      fondoMoneda: fondo.moneda,
      fondoPlazoMeses: fondo.plazoMeses,
      fondoTasaObjetivo: fondo.tasaObjetivo,
      existe: false,
      publicado: false,
      resumenCorto: "",
      tesis: "",
      estructura: "",
      preguntasFrecuentes: [],
      montoMinimo: fondo.moneda === "PEN" ? "25000.00" : "10000.00",
      moneda: fondo.moneda,
      rentabilidadObjetivoPct: fondo.tasaObjetivo,
      plazoMeses: fondo.plazoMeses,
      trackRecordResumen: "",
      frecuenciaPagos: "Trimestral",
      publicadoEnIso: null,
      actualizadoPorCorreo: null,
      updatedAtIso: null,
    };
  }

  return {
    fondoId: fondo.id,
    fondoCodigo: fondo.codigo,
    fondoNombre: fondo.nombre,
    fondoMoneda: fondo.moneda,
    fondoPlazoMeses: fondo.plazoMeses,
    fondoTasaObjetivo: fondo.tasaObjetivo,
    existe: true,
    publicado: f.publicado,
    resumenCorto: f.resumenCorto ?? "",
    tesis: f.tesis,
    estructura: f.estructura,
    preguntasFrecuentes: parsearPreguntasFrecuentes(f.preguntasFrecuentesJson),
    montoMinimo: f.montoMinimo,
    moneda: f.moneda,
    rentabilidadObjetivoPct: f.rentabilidadObjetivoPct,
    plazoMeses: f.plazoMeses,
    trackRecordResumen: f.trackRecordResumen ?? "",
    frecuenciaPagos: f.frecuenciaPagos ?? "",
    publicadoEnIso: f.publicadoEn ? f.publicadoEn.toISOString() : null,
    actualizadoPorCorreo: f.actualizadoPorCorreo,
    updatedAtIso: f.updatedAt.toISOString(),
  };
}

export function crearServicioCatalogo(deps: DependenciasCatalogo) {
  const { repositorio, almacenamiento } = deps;

  return {
    async listarCatalogoInversionista(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<CatalogoInversionistaDTO> {
      const actor = exigirInversionistaActivo(usuario);

      const [estadoAlta, publicados] = await Promise.all([
        repositorio.obtenerEstadoAltaUsuario(actor.id),
        repositorio.listarFondosPublicados(),
      ]);

      return {
        altaAprobada: estadoAlta === "APROBADO",
        estadoAlta,
        fondos: publicados.filter((f) => f.ficha.publicado).map(mapearResumenFondo),
      };
    },

    async obtenerFichaInversionista(
      usuario: UsuarioAcceso | null | undefined,
      codigo: string,
    ): Promise<FichaInversionistaResultadoDTO> {
      const actor = exigirInversionistaActivo(usuario);
      const publicado = await repositorio.obtenerFondoPublicadoPorCodigo(codigo);
      if (!publicado || !publicado.ficha.publicado) {
        throw new ErrorCatalogoNoEncontrado("No se encontró el fondo solicitado en el catálogo.");
      }

      const estadoAlta = await repositorio.obtenerEstadoAltaUsuario(actor.id);
      const fondoResumen = mapearResumenFondo(publicado);

      // Compuerta de cumplimiento: sin alta aprobada no se consultan ni exponen operaciones, garantías ni documentos.
      if (estadoAlta !== "APROBADO") {
        return {
          estado: "ALTA_PENDIENTE",
          altaAprobada: false,
          estadoAlta,
          fondo: fondoResumen,
        };
      }

      const detalle = await repositorio.obtenerDetalleOperativoFondo(publicado.fondoId);

      const operaciones: OperacionCatalogoDTO[] = detalle.operaciones.map((op) => {
        const ltvInfo = calcularLtvOperacionCatalogo({
          montoBase: op.monto,
          ltvDeclarado: op.ltv,
          cuotas: op.cuotasProyecto,
          garantias: op.garantias,
          ltvAlertaPct: detalle.ltvAlertaPct ?? undefined,
          ltvTopePct: detalle.ltvTopePct ?? undefined,
        });

        const cronograma = op.cuotasProyecto.map((cuota) => {
          const total = new Prisma.Decimal(cuota.capital)
            .plus(new Prisma.Decimal(cuota.interes))
            .toDecimalPlaces(2, MODO_REDONDEO)
            .toFixed(2);
          return {
            numero: cuota.numero,
            fechaVencimientoIso: cuota.fechaVencimiento.toISOString(),
            capital: cuota.capital,
            interes: cuota.interes,
            total,
            moneda: cuota.moneda,
            estado: cuota.estado,
          };
        });

        return {
          id: op.id,
          nombre: op.nombre,
          tipo: op.tipo,
          estado: op.estado,
          moneda: op.moneda,
          monto: op.monto,
          saldoCapital: ltvInfo.saldoCapital,
          plazoMeses: op.plazoMeses,
          tasaAnual: op.tasaAnual,
          tirProyecto: op.tirProyecto,
          ltvPct: ltvInfo.ltvPct,
          tasacionTotal: ltvInfo.tasacionTotal,
          garantiaResumen: op.garantiaResumen,
          originadorRazonSocial: op.originadorRazonSocial,
          garantias: op.garantias
            .filter((g) => g.estado !== "LIBERADA")
            .map((g) => ({
              id: g.id,
              tipo: g.tipo,
              titulo: g.titulo,
              detalle: g.detalle,
              moneda: g.moneda,
              valorDeclarado: g.valorDeclarado,
              tasacionVigente: g.tasacionVigente,
              fechaTasacionIso: g.fechaTasacion ? g.fechaTasacion.toISOString() : null,
              estado: g.estado,
            })),
          cronograma,
        };
      });

      const composicion = calcularComposicionFondo(
        operaciones.map((op) => ({
          id: op.id,
          nombre: op.nombre,
          monto: op.monto,
          moneda: op.moneda,
        })),
        publicado.ficha.moneda,
      );

      const operacionesMismaMoneda = operaciones.filter(
        (op) => op.moneda === publicado.ficha.moneda,
      );

      const tirObjetivoPromedioPct = calcularPromedioPonderadoDecimal(
        operacionesMismaMoneda.map((op) => ({
          peso: op.monto,
          valor: op.tirProyecto ?? op.tasaAnual,
        })),
      );

      const ltvPromedioPonderadoPct = calcularPromedioPonderadoDecimal(
        operacionesMismaMoneda.map((op) => ({
          peso: new Prisma.Decimal(op.saldoCapital).gt(CERO) ? op.saldoCapital : op.monto,
          valor: op.ltvPct,
        })),
      );

      const cronogramaPagos: CuotaCronogramaConsolidadoDTO[] = operaciones
        .flatMap((op) =>
          op.cronograma.map((cuota) => ({
            operacionId: op.id,
            operacionNombre: op.nombre,
            ...cuota,
          })),
        )
        .sort((a, b) => {
          const diff =
            new Date(a.fechaVencimientoIso).getTime() - new Date(b.fechaVencimientoIso).getTime();
          if (diff !== 0) return diff;
          return a.operacionNombre.localeCompare(b.operacionNombre);
        });

      return {
        estado: "COMPLETA",
        altaAprobada: true,
        estadoAlta: "APROBADO",
        fondo: fondoResumen,
        ficha: {
          tesis: publicado.ficha.tesis,
          estructura: publicado.ficha.estructura,
          preguntasFrecuentes: parsearPreguntasFrecuentes(publicado.ficha.preguntasFrecuentesJson),
          trackRecordResumen: publicado.ficha.trackRecordResumen,
          publicadoEnIso: publicado.ficha.publicadoEn
            ? publicado.ficha.publicadoEn.toISOString()
            : null,
        },
        kpis: {
          rentabilidadObjetivoPct: publicado.ficha.rentabilidadObjetivoPct,
          tirObjetivoPromedioPct,
          ltvPromedioPonderadoPct,
          totalOperacionesMonto: composicion.totalMonto,
          cantidadOperaciones: operaciones.length,
        },
        composicion,
        operaciones,
        cronogramaPagos,
        documentos: detalle.documentos,
      };
    },

    async descargarDocumentoCatalogo(
      usuario: UsuarioAcceso | null | undefined,
      codigoFondo: string,
      documentoId: string,
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaDocumentoCatalogo> {
      const actor = exigirInversionistaActivo(usuario);
      const publicado = await repositorio.obtenerFondoPublicadoPorCodigo(codigoFondo);
      if (!publicado || !publicado.ficha.publicado) {
        throw new ErrorCatalogoNoEncontrado("No se encontró el fondo solicitado en el catálogo.");
      }

      const estadoAlta = await repositorio.obtenerEstadoAltaUsuario(actor.id);
      if (estadoAlta !== "APROBADO") {
        throw new ErrorAltaRequeridaCatalogo();
      }

      const doc = await repositorio.obtenerDocumentoParaCatalogo(documentoId);
      if (
        !doc ||
        doc.fondoId !== publicado.fondoId ||
        !doc.fichaPublicada ||
        !doc.esActual ||
        !doc.visibleParaInversionistas
      ) {
        throw new ErrorCatalogoNoEncontrado("El documento solicitado no está disponible.");
      }

      const bytes = await almacenamiento.leer(doc.ruta);
      const hashActual = calcularSha256(bytes);
      if (hashActual !== doc.hashSha256) {
        throw new ErrorIntegridadCatalogo();
      }

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "CATALOGO_DOCUMENTO_DESCARGADO",
        entityType: "documento",
        entityId: doc.id,
        metadata: {
          origen: "catalogo",
          fondoId: doc.fondoId,
          fondoCodigo: doc.fondoCodigo,
          codigoDocumento: doc.codigoDocumento,
          version: doc.version,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        hashSha256: doc.hashSha256,
      };
    },

    async obtenerFichaPublicaBackoffice(
      usuario: UsuarioAcceso | null | undefined,
      fondoId: string,
    ): Promise<FichaPublicaBackofficeDTO> {
      exigirAdministrarFondo(usuario, fondoId);
      const fondo = await repositorio.obtenerFondoParaEdicion(fondoId);
      if (!fondo) {
        throw new ErrorCatalogoNoEncontrado("No se encontró el fondo solicitado.");
      }
      return mapearFichaBackoffice(fondo);
    },

    async guardarFichaPublicaFondo(
      usuario: UsuarioAcceso | null | undefined,
      fondoId: string,
      entrada: EntradaGuardarFichaPublica,
      ipAddress?: string | null,
    ): Promise<FichaPublicaBackofficeDTO> {
      const actor = exigirAdministrarFondo(usuario, fondoId);
      const fondoActual = await repositorio.obtenerFondoParaEdicion(fondoId);
      if (!fondoActual) {
        throw new ErrorCatalogoNoEncontrado("No se encontró el fondo solicitado.");
      }

      let validada;
      try {
        validada = validarEntradaFichaPublica(entrada);
      } catch (error) {
        if (error instanceof ErrorValidacionFichaPublica) {
          throw new ErrorValidacionCatalogo(error.message);
        }
        throw error;
      }

      const previa = fondoActual.fichaPublica;
      const estabaPublicada = Boolean(previa?.publicado);
      let publicadoEn: Date | null = null;
      if (validada.publicado) {
        publicadoEn = estabaPublicada && previa?.publicadoEn ? previa.publicadoEn : new Date();
      }

      let action: RegistroAuditoriaCatalogo["action"];
      if (!previa) {
        action = validada.publicado ? "FICHA_PUBLICA_PUBLICADA" : "FICHA_PUBLICA_CREADA";
      } else if (!estabaPublicada && validada.publicado) {
        action = "FICHA_PUBLICA_PUBLICADA";
      } else if (estabaPublicada && !validada.publicado) {
        action = "FICHA_PUBLICA_OCULTADA";
      } else {
        action = "FICHA_PUBLICA_ACTUALIZADA";
      }

      const guardado = await repositorio.guardarFichaPublicaConAuditoria(
        {
          fondoId,
          publicado: validada.publicado,
          resumenCorto: validada.resumenCorto,
          tesis: validada.tesis,
          estructura: validada.estructura,
          preguntasFrecuentes: validada.preguntasFrecuentes,
          montoMinimo: validada.montoMinimo,
          moneda: validada.moneda,
          rentabilidadObjetivoPct: validada.rentabilidadObjetivoPct,
          plazoMeses: validada.plazoMeses,
          trackRecordResumen: validada.trackRecordResumen,
          frecuenciaPagos: validada.frecuenciaPagos,
          publicadoEn,
          actualizadoPorId: actor.id,
          actualizadoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action,
          entityType: "ficha_publica_fondo",
          metadata: {
            fondoId,
            fondoCodigo: fondoActual.codigo,
            publicado: validada.publicado,
            estadoAnteriorPublicado: estabaPublicada,
            moneda: validada.moneda,
            montoMinimo: validada.montoMinimo,
            rentabilidadObjetivoPct: validada.rentabilidadObjetivoPct,
            plazoMeses: validada.plazoMeses,
            cantidadFaqs: validada.preguntasFrecuentes.length,
          },
          ipAddress: ipAddress ?? null,
        },
      );

      return mapearFichaBackoffice(guardado);
    },
  };
}

export type ServicioCatalogo = ReturnType<typeof crearServicioCatalogo>;
