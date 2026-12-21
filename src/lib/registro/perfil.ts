import { ETIQUETA_PERFIL_RESULTADO, PREGUNTAS_PERFIL_INVERSIONISTA } from "./catalogos";
import {
  ErrorRegistro,
  type PerfilResultado,
  type RespuestasPerfilInversionista,
  type ResultadoCalculoPerfil,
} from "./types";

const DETALLE_PERFIL: Record<
  PerfilResultado,
  { readonly explicacion: string; readonly plazoReferencial: string }
> = {
  CONSERVADOR: {
    explicacion:
      "Priorizas la estabilidad de tus flujos y una exposición acotada a variaciones. Una vez aprobada tu alta y habilitado el catálogo, te mostraremos fondos de renta fija respaldados por garantías y plazos acordes a este perfil.",
    plazoReferencial: "Horizonte referencial de 12 a 24 meses.",
  },
  MODERADO: {
    explicacion:
      "Buscas un equilibrio entre flujos periódicos y rentabilidad objetivo en plazos medianos. Una vez aprobada tu alta y habilitado el catálogo, podrás evaluar fondos de renta fija y mixtos, revisando sus garantías, LTV y cronograma antes de decidir.",
    plazoReferencial: "Horizonte referencial de 24 a 30 meses.",
  },
  DINAMICO: {
    explicacion:
      "Tienes experiencia previa y toleras variaciones temporales y permanencia más larga a cambio de una mayor rentabilidad objetivo. Una vez aprobada tu alta y habilitado el catálogo, podrás evaluar tanto fondos de renta fija como operaciones de renta variable respaldadas por garantías.",
    plazoReferencial: "Horizonte referencial de 24 a 36 meses o más.",
  },
};

export function explicarPerfilResultado(resultado: PerfilResultado): string {
  return DETALLE_PERFIL[resultado].explicacion;
}

export function clasificarPuntajePerfil(puntaje: number): PerfilResultado {
  if (puntaje <= 8) {
    return "CONSERVADOR";
  }
  if (puntaje <= 12) {
    return "MODERADO";
  }
  return "DINAMICO";
}

export function calcularPerfilInversionista(entrada: unknown): ResultadoCalculoPerfil {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    throw new ErrorRegistro(
      "Completa todas las preguntas del perfil de inversionista.",
      "VALIDACION",
      400,
    );
  }

  const datos = entrada as Record<string, unknown>;
  let puntaje = 0;
  const respuestas: Partial<RespuestasPerfilInversionista> = {};

  for (const definicion of PREGUNTAS_PERFIL_INVERSIONISTA) {
    const valorCrudo = datos[definicion.campo];
    const valor = typeof valorCrudo === "string" ? valorCrudo.trim() : "";
    const opcion = definicion.opciones.find((item) => item.valor === valor);
    if (!opcion) {
      throw new ErrorRegistro(
        `Selecciona una opción válida para: ${definicion.pregunta}`,
        "VALIDACION",
        400,
        definicion.campo,
      );
    }
    puntaje += opcion.puntaje;
    respuestas[definicion.campo] = opcion.valor;
  }

  const resultado = clasificarPuntajePerfil(puntaje);
  const detalle = DETALLE_PERFIL[resultado];

  return {
    puntaje,
    resultado,
    etiqueta: ETIQUETA_PERFIL_RESULTADO[resultado],
    explicacion: detalle.explicacion,
    plazoReferencial: detalle.plazoReferencial,
    respuestas: respuestas as RespuestasPerfilInversionista,
  };
}

export function normalizarRespuestasPerfil(valor: unknown): RespuestasPerfilInversionista | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    return null;
  }
  const datos = valor as Record<string, unknown>;
  const resultado: Partial<RespuestasPerfilInversionista> = {};
  for (const definicion of PREGUNTAS_PERFIL_INVERSIONISTA) {
    const crudo = datos[definicion.campo];
    if (typeof crudo !== "string") {
      return null;
    }
    const existe = definicion.opciones.some((item) => item.valor === crudo);
    if (!existe) {
      return null;
    }
    resultado[definicion.campo] = crudo;
  }
  return resultado as RespuestasPerfilInversionista;
}
