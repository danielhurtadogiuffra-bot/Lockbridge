import fs from "node:fs";
import path from "node:path";

export interface PaletaCorreo {
  navy: string;
  navy80: string;
  blue: string;
  gold: string;
  onGold: string;
  bg: string;
  surface: string;
  surfaceSunken: string;
  ink: string;
  ink2: string;
  inkMuted: string;
  inkInverse: string;
  inkInverse2: string;
  line: string;
  lineStrong: string;
  action: string;
  onAction: string;
  infoBg: string;
  gold10: string;
  gold30: string;
  fontSans: string;
}

let cachePaleta: PaletaCorreo | null = null;
let cacheLogoDataUri: string | null = null;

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

function leerVariable(bloque: string, nombre: string): string {
  const regex = new RegExp(`--${nombre}:\\s*([^;]+);`);
  const coincidencia = regex.exec(bloque);
  const valor = coincidencia?.[1]?.trim();
  if (!valor) {
    throw new Error(`Falta el token --${nombre} en src/styles/tokens.css.`);
  }
  return valor;
}

/**
 * Carga la paleta inline para clientes de correo directamente desde `src/styles/tokens.css`
 * (fuente autogenerada de `docs/marca/tokens.json`), evitando colores escritos a mano en `src/`.
 */
export function obtenerPaletaCorreo(): PaletaCorreo {
  if (cachePaleta) {
    return cachePaleta;
  }
  const rutaTokens = path.resolve(process.cwd(), "src", "styles", "tokens.css");
  const css = fs.readFileSync(rutaTokens, "utf8");
  const bloque = extraerBloqueClaro(css);

  cachePaleta = {
    navy: leerVariable(bloque, "color-navy"),
    navy80: leerVariable(bloque, "color-navy-80"),
    blue: leerVariable(bloque, "color-blue"),
    gold: leerVariable(bloque, "color-gold"),
    onGold: leerVariable(bloque, "color-on-gold"),
    bg: leerVariable(bloque, "color-bg"),
    surface: leerVariable(bloque, "color-surface"),
    surfaceSunken: leerVariable(bloque, "color-surface-sunken"),
    ink: leerVariable(bloque, "color-ink"),
    ink2: leerVariable(bloque, "color-ink-2"),
    inkMuted: leerVariable(bloque, "color-ink-muted"),
    inkInverse: leerVariable(bloque, "color-ink-inverse"),
    inkInverse2: leerVariable(bloque, "color-ink-inverse-2"),
    line: leerVariable(bloque, "color-line"),
    lineStrong: leerVariable(bloque, "color-line-strong"),
    action: leerVariable(bloque, "color-action"),
    onAction: leerVariable(bloque, "color-on-action"),
    infoBg: leerVariable(bloque, "color-info-bg"),
    gold10: leerVariable(bloque, "color-gold-10"),
    gold30: leerVariable(bloque, "color-gold-30"),
    fontSans: leerVariable(bloque, "font-sans"),
  };

  return cachePaleta;
}

export function obtenerLogoCorreoDataUri(): string {
  if (cacheLogoDataUri) {
    return cacheLogoDataUri;
  }
  const rutaLogo = path.resolve(
    process.cwd(),
    "public",
    "brand",
    "logos",
    "lockbridge-horizontal-bicolor-oscuro.svg",
  );
  const svgBase64 = fs.readFileSync(rutaLogo).toString("base64");
  cacheLogoDataUri = `data:image/svg+xml;base64,${svgBase64}`;
  return cacheLogoDataUri;
}
