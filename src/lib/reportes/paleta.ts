import fs from "node:fs";
import path from "node:path";

export interface PaletaReporte {
  navy: string;
  blue: string;
  gray: string;
  gold: string;
  onGold: string;
  surface: string;
  surfaceSunken: string;
  ink: string;
  ink2: string;
  inkMuted: string;
  inkInverse: string;
  line: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  infoBg: string;
  gold10: string;
  fontSans: string;
}

let cachePaleta: PaletaReporte | null = null;

function extraerBloqueClaro(css: string): string {
  const match = /:root,\s*\[data-theme="light"\]\s*\{/.exec(css);
  if (!match || match.index === undefined) {
    throw new Error("No se encontró el bloque de tema claro en src/styles/tokens.css.");
  }
  const inicio = css.indexOf("{", match.index);
  let profundidad = 0;
  for (let i = inicio; i < css.length; i += 1) {
    if (css[i] === "{") profundidad += 1;
    if (css[i] === "}") {
      profundidad -= 1;
      if (profundidad === 0) {
        return css.slice(inicio + 1, i);
      }
    }
  }
  throw new Error("El bloque de tema claro en src/styles/tokens.css está incompleto.");
}

function leerHexSinNumeral(bloque: string, nombre: string): string {
  const regex = new RegExp(`--${nombre}:\\s*([^;]+);`);
  const coincidencia = regex.exec(bloque);
  const valor = coincidencia?.[1]?.trim();
  if (!valor) {
    throw new Error(`Falta el token --${nombre} en src/styles/tokens.css.`);
  }
  return valor.replace(/^#/, "").toUpperCase();
}

/**
 * Carga la paleta de marca directamente desde `src/styles/tokens.css` para estilizar
 * documentos OOXML (`.docx`) y hojas de cálculo (`.xlsx`) sin escribir colores literales en `src/`.
 */
export function obtenerPaletaReporte(): PaletaReporte {
  if (cachePaleta) {
    return cachePaleta;
  }
  const rutaTokens = path.resolve(process.cwd(), "src", "styles", "tokens.css");
  const css = fs.readFileSync(rutaTokens, "utf8");
  const bloque = extraerBloqueClaro(css);

  cachePaleta = {
    navy: leerHexSinNumeral(bloque, "color-navy"),
    blue: leerHexSinNumeral(bloque, "color-blue"),
    gray: leerHexSinNumeral(bloque, "color-gray"),
    gold: leerHexSinNumeral(bloque, "color-gold"),
    onGold: leerHexSinNumeral(bloque, "color-on-gold"),
    surface: leerHexSinNumeral(bloque, "color-surface"),
    surfaceSunken: leerHexSinNumeral(bloque, "color-surface-sunken"),
    ink: leerHexSinNumeral(bloque, "color-ink"),
    ink2: leerHexSinNumeral(bloque, "color-ink-2"),
    inkMuted: leerHexSinNumeral(bloque, "color-ink-muted"),
    inkInverse: leerHexSinNumeral(bloque, "color-ink-inverse"),
    line: leerHexSinNumeral(bloque, "color-line"),
    success: leerHexSinNumeral(bloque, "color-success"),
    successBg: leerHexSinNumeral(bloque, "color-success-bg"),
    warning: leerHexSinNumeral(bloque, "color-warning"),
    warningBg: leerHexSinNumeral(bloque, "color-warning-bg"),
    infoBg: leerHexSinNumeral(bloque, "color-info-bg"),
    gold10: leerHexSinNumeral(bloque, "color-gold-10"),
    fontSans: "Poppins",
  };

  return cachePaleta;
}

export function argbExcel(hexSinNumeral: string): string {
  return `FF${hexSinNumeral.toUpperCase()}`;
}
