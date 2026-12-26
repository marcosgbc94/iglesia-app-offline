import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import esLocale from "@/i18n/locales/es.json";
import enLocale from "@/i18n/locales/en.json";

const SRC_ROOT = path.resolve(process.cwd(), "src");
const SPANISH_ACCENTS_RE = /[áéíóúñüÁÉÍÓÚÑÜ¿¡]/;

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      const rel = path.relative(SRC_ROOT, full).replace(/\\/g, "/");
      if (
        !rel.startsWith("i18n/") &&
        !rel.startsWith("test/") &&
        !rel.includes(".test.") &&
        !rel.includes(".spec.")
      ) {
        out.push(full);
      }
    }
  }
  return out.sort();
}

function flattenLocaleKeys(tree: Record<string, unknown>): Map<string, string> {
  const keys = new Map<string, string>();
  for (const [section, bucket] of Object.entries(tree)) {
    if (section === "_meta" || !bucket || typeof bucket !== "object") continue;
    for (const [k, v] of Object.entries(bucket as Record<string, unknown>)) {
      if (typeof v === "string") {
        keys.set(`${section}.${k}`, v);
      }
    }
  }
  return keys;
}

const UI_ATTRS = new Set([
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "label",
  "description",
  "emptyText",
  "confirmLabel",
  "cancelLabel",
  "centerLabel",
]);

describe("i18n source hygiene & static key integrity", () => {
  const sourceFiles = walkSourceFiles(SRC_ROOT);
  const esKeys = flattenLocaleKeys(esLocale as Record<string, unknown>);
  const enKeys = flattenLocaleKeys(enLocale as Record<string, unknown>);

  it("ensures every static t(), tCurrent(), labelKey, and descriptionKey in src/ exists in both es.json and en.json", () => {
    const missing: string[] = [];

    for (const file of sourceFiles) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
      const code = fs.readFileSync(file, "utf8");
      const sf = ts.createSourceFile(
        file,
        code,
        ts.ScriptTarget.Latest,
        true,
        file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );

      const checkKey = (key: string, pos: number) => {
        if (!esKeys.has(key) || !enKeys.has(key)) {
          const { line } = sf.getLineAndCharacterOfPosition(pos);
          missing.push(`${rel}:${line + 1} -> "${key}" (es=${esKeys.has(key)}, en=${enKeys.has(key)})`);
        }
      };

      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          const fn = node.expression.text;
          if ((fn === "t" || fn === "tCurrent") && node.arguments[0]) {
            const arg = node.arguments[0];
            if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
              checkKey(arg.text, arg.getStart(sf));
            } else if (ts.isConditionalExpression(arg)) {
              if (ts.isStringLiteral(arg.whenTrue)) checkKey(arg.whenTrue.text, arg.whenTrue.getStart(sf));
              if (ts.isStringLiteral(arg.whenFalse)) checkKey(arg.whenFalse.text, arg.whenFalse.getStart(sf));
            }
          }
        }
        if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
          if (
            (node.name.text === "labelKey" || node.name.text === "descriptionKey") &&
            ts.isStringLiteral(node.initializer)
          ) {
            checkKey(node.initializer.text, node.initializer.getStart(sf));
          }
        }
        ts.forEachChild(node, visit);
      };

      visit(sf);
    }

    expect(missing).toEqual([]);
  });

  it("forbids TranslationKey/any casts on i18n keys and forbids legacy *Es time helpers outside utils.ts", () => {
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
      const code = fs.readFileSync(file, "utf8");
      const sf = ts.createSourceFile(
        file,
        code,
        ts.ScriptTarget.Latest,
        true,
        file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );

      const visit = (node: ts.Node) => {
        if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
          const typeName = node.type.getText(sf);
          if (typeName === "TranslationKey") {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            violations.push(`${rel}:${line + 1} uses "as TranslationKey"`);
          }
        }
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          const fn = node.expression.text;
          if (
            (fn === "formatRelativeTimeEs" || fn === "formatLocalDateTimeEs") &&
            rel !== "src/lib/utils.ts"
          ) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            violations.push(`${rel}:${line + 1} calls legacy helper ${fn}`);
          }
        }
        ts.forEachChild(node, visit);
      };

      visit(sf);
    }

    expect(violations).toEqual([]);
  });

  it("forbids Spanish accented UI literals in JSXText and UI JSX attributes", () => {
    const leaks: string[] = [];

    for (const file of sourceFiles) {
      if (!file.endsWith(".tsx")) continue;
      const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
      const code = fs.readFileSync(file, "utf8");
      const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

      const visit = (node: ts.Node) => {
        if (ts.isJsxText(node)) {
          const txt = node.getText(sf).trim();
          if (txt && SPANISH_ACCENTS_RE.test(txt)) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            leaks.push(`${rel}:${line + 1} JSXText: "${txt}"`);
          }
        }
        if (ts.isJsxAttribute(node) && UI_ATTRS.has(node.name.getText(sf)) && node.initializer) {
          if (ts.isStringLiteral(node.initializer) && SPANISH_ACCENTS_RE.test(node.initializer.text)) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            leaks.push(`${rel}:${line + 1} ${node.name.getText(sf)}="${node.initializer.text}"`);
          }
        }
        ts.forEachChild(node, visit);
      };

      visit(sf);
    }

    expect(leaks).toEqual([]);
  });

  it("keeps en.json free of Spanish accented characters and keeps all locale values under 500 chars", () => {
    const badEn: string[] = [];
    const oversized: string[] = [];

    for (const [key, val] of esKeys.entries()) {
      if (val.length >= 500) oversized.push(`es:${key} (${val.length})`);
    }
    for (const [key, val] of enKeys.entries()) {
      if (val.length >= 500) oversized.push(`en:${key} (${val.length})`);
      if (SPANISH_ACCENTS_RE.test(val)) badEn.push(`${key}: "${val}"`);
    }

    expect(badEn).toEqual([]);
    expect(oversized).toEqual([]);
  });
});
