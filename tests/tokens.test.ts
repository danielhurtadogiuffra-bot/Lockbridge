import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface ThemedValue {
  light: string;
  dark?: string;
}

interface ColorToken {
  name: string;
  value: ThemedValue;
}

interface FontFaceToken {
  family: string;
  file: string;
  weight: string;
}

interface TypeStyleToken {
  name: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: number;
  letterSpacing?: string;
}

interface TypeGroup {
  name: string;
  family: "display" | "sans";
  styles: TypeStyleToken[];
}

interface SimpleToken {
  name: string;
  value: string;
}

interface ShadowToken {
  name: string;
  value: ThemedValue;
}

interface TokensFile {
  color: { tokens: ColorToken[] };
  type: {
    fonts: FontFaceToken[];
    families: { display: string; sans: string };
    groups: TypeGroup[];
  };
  spacing: { tokens: SimpleToken[] };
  radius: { tokens: SimpleToken[] };
  shadow: { tokens: ShadowToken[] };
  layout: { tokens: SimpleToken[] };
}

const repoRoot = path.resolve(import.meta.dirname, "..");
const tokensJsonPath = path.join(repoRoot, "docs", "marca", "tokens.json");
const tokensCssPath = path.join(repoRoot, "src", "styles", "tokens.css");
const srcDir = path.join(repoRoot, "src");
const publicBrandDir = path.join(repoRoot, "public", "brand");

const tokens = JSON.parse(fs.readFileSync(tokensJsonPath, "utf8")) as TokensFile;

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx|css)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

function extractBlock(css: string, selectorPattern: RegExp): string {
  const match = css.match(selectorPattern);
  if (!match || match.index === undefined) {
    return "";
  }
  const openIndex = css.indexOf("{", match.index);
  if (openIndex === -1) {
    return "";
  }

  let depth = 0;
  for (let i = openIndex; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        return css.slice(openIndex + 1, i);
      }
    }
  }
  return "";
}

describe("tokens de marca Lockbridge", () => {
  it("genera src/styles/tokens.css con todas las variables de docs/marca/tokens.json", () => {
    expect(fs.existsSync(tokensCssPath)).toBe(true);
    const css = fs.readFileSync(tokensCssPath, "utf8");

    for (const font of tokens.type.fonts) {
      expect(css).toContain(`font-family: "${font.family}";`);
      expect(css).toContain(`url("/brand/${font.file}") format("truetype")`);
      expect(css).toContain(`font-weight: ${font.weight};`);
    }

    const lightBlock = extractBlock(css, /:root,\s*\[data-theme="light"\]\s*\{/);
    expect(lightBlock).not.toBe("");

    for (const color of tokens.color.tokens) {
      expect(lightBlock).toContain(`--color-${color.name}: ${color.value.light};`);
    }

    expect(lightBlock).toContain(`--font-display: ${tokens.type.families.display};`);
    expect(lightBlock).toContain(`--font-sans: ${tokens.type.families.sans};`);

    for (const group of tokens.type.groups) {
      for (const style of group.styles) {
        expect(lightBlock).toContain(`--text-${style.name}-family: var(--font-${group.family});`);
        expect(lightBlock).toContain(`--text-${style.name}-size: ${style.fontSize};`);
        expect(lightBlock).toContain(`--text-${style.name}-line-height: ${style.lineHeight};`);
        expect(lightBlock).toContain(`--text-${style.name}-weight: ${style.fontWeight};`);
        if (style.letterSpacing !== undefined) {
          expect(lightBlock).toContain(`--text-${style.name}-tracking: ${style.letterSpacing};`);
        }
      }
    }

    for (const spacing of tokens.spacing.tokens) {
      expect(lightBlock).toContain(`--${spacing.name}: ${spacing.value};`);
    }

    for (const radius of tokens.radius.tokens) {
      expect(lightBlock).toContain(`--${radius.name}: ${radius.value};`);
    }

    for (const shadow of tokens.shadow.tokens) {
      expect(lightBlock).toContain(`--${shadow.name}: ${shadow.value.light};`);
    }

    for (const layout of tokens.layout.tokens) {
      expect(lightBlock).toContain(`--${layout.name}: ${layout.value};`);
    }
  });

  it("define los temas claro y oscuro con valores diferenciados", () => {
    const css = fs.readFileSync(tokensCssPath, "utf8");

    expect(css).toContain('[data-theme="light"]');
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain("@media (prefers-color-scheme: dark)");

    const lightBlock = extractBlock(css, /:root,\s*\[data-theme="light"\]\s*\{/);
    const darkBlock = extractBlock(css, /(?:^|\n)\[data-theme="dark"\]\s*\{/);
    const mediaDarkBlock = extractBlock(css, /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{/);

    expect(lightBlock).toContain("color-scheme: light;");
    expect(darkBlock).toContain("color-scheme: dark;");
    expect(mediaDarkBlock).toContain(':root:not([data-theme="light"])');

    const bgToken = tokens.color.tokens.find((token) => token.name === "bg");
    expect(bgToken?.value.light).toBe("#F4F6F8");
    expect(bgToken?.value.dark).toBe("#1A2835");
    expect(lightBlock).toContain("--color-bg: #F4F6F8;");
    expect(darkBlock).toContain("--color-bg: #1A2835;");
    expect(mediaDarkBlock).toContain("--color-bg: #1A2835;");

    for (const color of tokens.color.tokens) {
      if (color.value.dark !== undefined) {
        expect(darkBlock).toContain(`--color-${color.name}: ${color.value.dark};`);
        expect(mediaDarkBlock).toContain(`--color-${color.name}: ${color.value.dark};`);
      }
    }

    for (const shadow of tokens.shadow.tokens) {
      if (shadow.value.dark !== undefined) {
        expect(darkBlock).toContain(`--${shadow.name}: ${shadow.value.dark};`);
        expect(mediaDarkBlock).toContain(`--${shadow.name}: ${shadow.value.dark};`);
      }
    }
  });

  it("publica los logos y fuentes tipográficas en public/brand/", () => {
    const darkLogoPath = path.join(
      publicBrandDir,
      "logos",
      "lockbridge-horizontal-bicolor-oscuro.svg",
    );
    expect(fs.existsSync(darkLogoPath)).toBe(true);

    for (const font of tokens.type.fonts) {
      const fontPath = path.join(publicBrandDir, font.file);
      expect(fs.existsSync(fontPath)).toBe(true);
    }
  });

  it("impide colores escritos a mano en src/ fuera de src/styles/tokens.css", () => {
    const sourceFiles = collectSourceFiles(srcDir).filter(
      (filePath) => path.resolve(filePath) !== path.resolve(tokensCssPath),
    );

    const hardcodedColorPatterns = [/#[0-9a-fA-F]{3,8}\b/, /\brgba?\s*\(/i, /\bhsla?\s*\(/i];
    const violations: string[] = [];

    for (const filePath of sourceFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const lines = content.split(/\r?\n/);

      lines.forEach((line, index) => {
        for (const pattern of hardcodedColorPatterns) {
          if (pattern.test(line)) {
            const relative = path.relative(repoRoot, filePath);
            violations.push(`${relative}:${index + 1} -> ${line.trim()}`);
            break;
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
