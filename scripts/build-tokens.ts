import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface ThemeMeta {
  id: string;
  name: string;
}

interface ThemedValue {
  light: string;
  dark?: string;
}

interface ColorToken {
  name: string;
  value: ThemedValue;
  usage?: string;
}

interface FontFaceToken {
  family: string;
  file: string;
  weight: string;
}

interface TypeFamilies {
  display: string;
  sans: string;
}

interface TypeStyleToken {
  name: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: number;
  letterSpacing?: string;
  sample?: string;
  usage?: string;
}

interface TypeGroup {
  name: string;
  family: keyof TypeFamilies;
  styles: TypeStyleToken[];
}

interface SimpleToken {
  name: string;
  value: string;
  usage?: string;
}

interface ShadowToken {
  name: string;
  value: ThemedValue;
  usage?: string;
}

interface TokensFile {
  name: string;
  version: number;
  color: {
    themes: ThemeMeta[];
    tokens: ColorToken[];
  };
  type: {
    fonts: FontFaceToken[];
    families: TypeFamilies;
    groups: TypeGroup[];
  };
  spacing: {
    tokens: SimpleToken[];
  };
  radius: {
    tokens: SimpleToken[];
  };
  shadow: {
    tokens: ShadowToken[];
  };
  layout: {
    tokens: SimpleToken[];
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function assertTokensFile(value: unknown): asserts value is TokensFile {
  if (!isRecord(value)) {
    throw new Error("docs/marca/tokens.json debe contener un objeto JSON válido.");
  }

  const requiredSections = ["color", "type", "spacing", "radius", "shadow", "layout"] as const;
  for (const section of requiredSections) {
    if (!isRecord(value[section])) {
      throw new Error(`Falta la sección obligatoria "${section}" en tokens.json.`);
    }
  }
}

function buildFontFaces(fonts: FontFaceToken[]): string[] {
  return fonts.map(
    (font) => `@font-face {
  font-family: "${font.family}";
  src: url("/brand/${font.file}") format("truetype");
  font-weight: ${font.weight};
  font-style: normal;
  font-display: swap;
}`,
  );
}

function buildLightDeclarations(tokens: TokensFile): string[] {
  const lines: string[] = ["color-scheme: light;"];

  lines.push("");
  lines.push("/* Colores */");
  for (const token of tokens.color.tokens) {
    lines.push(`--color-${token.name}: ${token.value.light};`);
  }

  lines.push("");
  lines.push("/* Familias tipográficas */");
  lines.push(`--font-display: ${tokens.type.families.display};`);
  lines.push(`--font-sans: ${tokens.type.families.sans};`);

  lines.push("");
  lines.push("/* Escala tipográfica */");
  for (const group of tokens.type.groups) {
    for (const style of group.styles) {
      lines.push(`--text-${style.name}-family: var(--font-${group.family});`);
      lines.push(`--text-${style.name}-size: ${style.fontSize};`);
      lines.push(`--text-${style.name}-line-height: ${style.lineHeight};`);
      lines.push(`--text-${style.name}-weight: ${style.fontWeight};`);
      if (style.letterSpacing !== undefined) {
        lines.push(`--text-${style.name}-tracking: ${style.letterSpacing};`);
      }
    }
  }

  lines.push("");
  lines.push("/* Espaciado */");
  for (const token of tokens.spacing.tokens) {
    lines.push(`--${token.name}: ${token.value};`);
  }

  lines.push("");
  lines.push("/* Radios */");
  for (const token of tokens.radius.tokens) {
    lines.push(`--${token.name}: ${token.value};`);
  }

  lines.push("");
  lines.push("/* Sombras */");
  for (const token of tokens.shadow.tokens) {
    lines.push(`--${token.name}: ${token.value.light};`);
  }

  lines.push("");
  lines.push("/* Layout */");
  for (const token of tokens.layout.tokens) {
    lines.push(`--${token.name}: ${token.value};`);
  }

  return lines;
}

function buildDarkDeclarations(tokens: TokensFile): string[] {
  const lines: string[] = ["color-scheme: dark;"];

  for (const token of tokens.color.tokens) {
    if (token.value.dark !== undefined) {
      lines.push(`--color-${token.name}: ${token.value.dark};`);
    }
  }

  for (const token of tokens.shadow.tokens) {
    if (token.value.dark !== undefined) {
      lines.push(`--${token.name}: ${token.value.dark};`);
    }
  }

  return lines;
}

function indent(lines: string[], spaces: number): string {
  const pad = " ".repeat(spaces);
  return lines.map((line) => (line === "" ? "" : `${pad}${line}`)).join("\n");
}

function generateTokensCss(tokens: TokensFile): string {
  const header = `/*
 * Archivo autogenerado desde docs/marca/tokens.json con \`pnpm tokens:build\`.
 * No editar manualmente: modifica la fuente y vuelve a ejecutar el generador.
 */`;

  const fontFaces = buildFontFaces(tokens.type.fonts).join("\n\n");
  const lightBlock = `:root,\n[data-theme="light"] {\n${indent(buildLightDeclarations(tokens), 2)}\n}`;
  const darkDeclarations = buildDarkDeclarations(tokens);
  const darkBlock = `[data-theme="dark"] {\n${indent(darkDeclarations, 2)}\n}`;
  const darkMediaBlock = `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${indent(darkDeclarations, 4)}\n  }\n}`;

  return [header, fontFaces, lightBlock, darkBlock, darkMediaBlock].join("\n\n") + "\n";
}

function main(): void {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(currentDir, "..");
  const inputPath = path.join(repoRoot, "docs", "marca", "tokens.json");
  const outputPath = path.join(repoRoot, "src", "styles", "tokens.css");

  const rawContent = fs.readFileSync(inputPath, "utf8");
  const parsed: unknown = JSON.parse(rawContent);
  assertTokensFile(parsed);

  const css = generateTokensCss(parsed);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, css, "utf8");

  console.log(`Tokens generados en ${path.relative(repoRoot, outputPath)}`);
}

main();
