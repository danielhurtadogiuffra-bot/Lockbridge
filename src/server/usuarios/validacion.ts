import { type RolUsuario, esRolUsuario } from "../../lib/acceso";

export class ErrorUsuarioDominio extends Error {
  readonly codigo: string;
  readonly status: number;

  constructor(mensaje: string, codigo: string, status = 400) {
    super(mensaje);
    this.name = "ErrorUsuarioDominio";
    this.codigo = codigo;
    this.status = status;
  }
}

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validarCorreo(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorUsuarioDominio("Ingresa un correo electrónico válido.", "CORREO_INVALIDO", 400);
  }
  const limpio = valor.trim().toLowerCase();
  if (!limpio || limpio.length > 254 || !REGEX_CORREO.test(limpio)) {
    throw new ErrorUsuarioDominio("Ingresa un correo electrónico válido.", "CORREO_INVALIDO", 400);
  }
  return limpio;
}

export function validarNombre(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorUsuarioDominio("Ingresa el nombre completo.", "NOMBRE_INVALIDO", 400);
  }
  const limpio = valor.trim().replace(/\s+/g, " ");
  if (limpio.length < 2 || limpio.length > 160) {
    throw new ErrorUsuarioDominio(
      "El nombre completo debe tener entre 2 y 160 caracteres.",
      "NOMBRE_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarClaveNueva(valor: unknown, campo = "contraseña"): string {
  if (typeof valor !== "string") {
    throw new ErrorUsuarioDominio(`Ingresa una ${campo} válida.`, "CLAVE_INVALIDA", 400);
  }
  if (valor.length < 8 || valor.length > 128) {
    throw new ErrorUsuarioDominio(
      `La ${campo} debe tener entre 8 y 128 caracteres.`,
      "CLAVE_INVALIDA",
      400,
    );
  }
  return valor;
}

export function validarRolUsuario(valor: unknown): RolUsuario {
  if (!esRolUsuario(valor)) {
    throw new ErrorUsuarioDominio("Selecciona un rol válido.", "ROL_INVALIDO", 400);
  }
  return valor;
}

export function normalizarFondosIds(valor: unknown): string[] {
  if (valor === undefined || valor === null) {
    return [];
  }
  if (!Array.isArray(valor)) {
    throw new ErrorUsuarioDominio(
      "La lista de fondos asignados no es válida.",
      "FONDOS_INVALIDOS",
      400,
    );
  }
  const unicos = new Set<string>();
  for (const item of valor) {
    if (typeof item === "string") {
      const limpio = item.trim();
      if (limpio) {
        unicos.add(limpio);
      }
    }
  }
  return Array.from(unicos);
}

export function normalizarOpcionalId(valor: unknown): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorUsuarioDominio("El identificador enviado no es válido.", "ID_INVALIDO", 400);
  }
  const limpio = valor.trim();
  return limpio ? limpio : null;
}

export interface ArgumentosCrearAdmin {
  correo: string;
  nombre: string;
}

/**
 * Interpreta argumentos de `pnpm admin:crear --correo ... --nombre ...`.
 * Acepta tanto `--correo x` como `--correo=x`, y omite un separador `--` inicial.
 */
export function parsearArgumentosCrearAdmin(argv: readonly string[]): ArgumentosCrearAdmin {
  let correoCrudo: string | undefined;
  let nombreCrudo: string | undefined;

  const args = argv[0] === "--" ? argv.slice(1) : argv;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    if (arg === "--correo") {
      correoCrudo = args[i + 1];
      i += 1;
    } else if (arg.startsWith("--correo=")) {
      correoCrudo = arg.slice("--correo=".length);
    } else if (arg === "--nombre") {
      nombreCrudo = args[i + 1];
      i += 1;
    } else if (arg.startsWith("--nombre=")) {
      nombreCrudo = arg.slice("--nombre=".length);
    } else if (arg.startsWith("-")) {
      throw new ErrorUsuarioDominio(
        `Argumento no reconocido: ${arg}. Usa --correo y --nombre.`,
        "ARGUMENTO_INVALIDO",
        400,
      );
    }
  }

  return {
    correo: validarCorreo(correoCrudo),
    nombre: validarNombre(nombreCrudo),
  };
}
