#!/usr/bin/env node
/**
 * Guards every specimen in `src/specimens/<slug>/`.
 *
 * Enforced Single-Source-of-Truth (SSOT) layout per folder:
 *   - `meta.ts`
 *   - `prompt.md`    (non-empty AI implementation spec)
 *   - `Demo.tsx`     (thin gallery adapter)
 *   - `<Name>.tsx`   (the single standalone component — both rendered via Demo
 *                     and served directly via `/specimens/<slug>/docs.json`)
 */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPECIMENS_DIR = path.join(ROOT, "src", "specimens");
const REGISTRY_PATH = path.join(SPECIMENS_DIR, "registry.ts");
const LEGACY_LOCK_PATH = path.join(SPECIMENS_DIR, "docs.lock.json");

const normalize = (text) => text.replace(/\r\n/g, "\n");

const ALLOWED_MODULES = new Set(["react", "react-dom", "lucide-react"]);
const FORBIDDEN_GLOBAL_CLASSES = [
  "ratchet-digit-anim",
  "stream-word-anim",
  "stream-cursor-pulse",
  "stream-cursor-anim",
  "stream-shimmer-text",
  "word-roll-mask",
  "word-roll-width-anim",
  "word-roll-enter-anim",
  "word-roll-exit-anim",
  "morph-pill-orbit-anim",
  "prompt-launch-anim",
  "prompt-bar-anim",
  "prompt-sheen-anim",
  "prompt-orbit-anim",
  "otp-digit-in-anim",
  "otp-success-hop-anim",
  "otp-caret-anim",
  "stepper-pure-shell",
  "stepper-pure-btn",
  "stepper-pure-icon",
  "stepper-pure-thumb",
  "stepper-pure-digit",
];

function moduleSpecifiers(code) {
  const specifiers = new Set();
  const patterns = [
    /\bfrom\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of code.matchAll(pattern)) specifiers.add(match[1]);
  }
  return [...specifiers];
}

const problems = [];
const problemsBySlug = new Set();
const rows = [];

function fail(slug, kind, message) {
  problems.push({ slug, kind, message });
  problemsBySlug.add(slug);
}

async function readRegistryKeys() {
  const source = await readFile(REGISTRY_PATH, "utf8");
  const keys = [...source.matchAll(/^ {2}"([a-z0-9-]+)": \{$/gm)].map((m) => m[1]);
  if (keys.length === 0) {
    throw new Error("Could not parse any entries out of registry.ts");
  }
  return keys;
}

function syntaxErrors(code, fileName) {
  const result = ts.transpileModule(code, {
    fileName: `${fileName}.tsx`,
    reportDiagnostics: true,
    compilerOptions: {
      jsx: ts.JsxEmit.Preserve,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  return (result.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error
  );
}

function formatDiagnostic(diagnostic) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ");
  if (diagnostic.file && typeof diagnostic.start === "number") {
    const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
    return `${line + 1}:${character + 1} ${message}`;
  }
  return message;
}

const TAG_RE = /^[a-z0-9-]+$/;

function getObjectProp(obj, name) {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
        ? prop.name.text
        : null;
    if (key === name) return prop.initializer;
  }
  return null;
}

function validateMeta(slug, source) {
  const sf = ts.createSourceFile(`${slug}/meta.ts`, source, ts.ScriptTarget.ES2022, true);
  let metaObj = null;
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.name.text === "meta" && decl.initializer && ts.isObjectLiteralExpression(decl.initializer)) {
        metaObj = decl.initializer;
      }
    }
  }
  if (!metaObj) {
    fail(slug, "meta", "meta.ts must export a `meta` object literal");
    return;
  }

  const summaryNode = getObjectProp(metaObj, "summary");
  if (!summaryNode || !ts.isStringLiteral(summaryNode) || summaryNode.text.trim().length === 0) {
    fail(slug, "meta", "meta.summary must be a non-empty string literal");
  } else if (summaryNode.text.trim().length > 140) {
    fail(slug, "meta", `meta.summary is ${summaryNode.text.trim().length} chars (keep <= 140)`);
  }

  const tagsNode = getObjectProp(metaObj, "tags");
  if (!tagsNode || !ts.isArrayLiteralExpression(tagsNode)) {
    fail(slug, "meta", "meta.tags must be an array literal of 3-6 lowercase keywords");
    return;
  }
  const tags = [];
  for (const el of tagsNode.elements) {
    if (!ts.isStringLiteral(el) || !TAG_RE.test(el.text)) {
      fail(slug, "meta", "meta.tags entries must be lowercase kebab-case string literals");
      return;
    }
    tags.push(el.text);
  }
  if (tags.length < 3 || tags.length > 6) {
    fail(slug, "meta", `meta.tags must contain 3-6 keywords (found ${tags.length})`);
  }
  if (new Set(tags).size !== tags.length) {
    fail(slug, "meta", "meta.tags must not contain duplicate entries");
  }
}

function validatePortableCode(slug, fileName, code) {
  if (code.trim().length === 0) {
    fail(slug, "payload", `${fileName} is empty`);
    return;
  }
  const diagnostics = syntaxErrors(code, fileName);
  for (const diagnostic of diagnostics.slice(0, 3)) {
    fail(slug, "syntax", formatDiagnostic(diagnostic));
  }
  for (const specifier of moduleSpecifiers(code)) {
    if (ALLOWED_MODULES.has(specifier)) continue;
    fail(
      slug,
      "portability",
      `${fileName} imports "${specifier}" — only ${[...ALLOWED_MODULES].join(", ")} are safe to assume`
    );
  }
  for (const cls of FORBIDDEN_GLOBAL_CLASSES) {
    if (new RegExp(`(^|["'\\s.])${cls}($|["'\\s:{])`).test(code)) {
      fail(
        slug,
        "portability",
        `${fileName} references removed global CSS class "${cls}" — standalone components must be self-contained`
      );
    }
  }
}

if (existsSync(LEGACY_LOCK_PATH)) {
  fail("docs.lock.json", "legacy", "remove retired src/specimens/docs.lock.json");
}

const registryKeys = await readRegistryKeys();
const entries = (await readdir(SPECIMENS_DIR, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

for (const slug of entries.filter((name) => !registryKeys.includes(name))) {
  fail(slug, "registry", "folder exists but has no entry in registry.ts");
}
for (const slug of registryKeys.filter((key) => !entries.includes(key))) {
  fail(slug, "registry", "registry.ts entry has no matching folder");
}

for (const slug of entries) {
  const dir = path.join(SPECIMENS_DIR, slug);
  const files = await readdir(dir);
  const tsxFiles = files.filter((file) => file.endsWith(".tsx"));
  const standaloneFiles = tsxFiles.filter((file) => file !== "Demo.tsx");

  if (
    !files.includes("meta.ts") ||
    !files.includes("prompt.md") ||
    !files.includes("Demo.tsx") ||
    standaloneFiles.length !== 1
  ) {
    fail(
      slug,
      "structure",
      "SSOT specimen requires meta.ts, prompt.md, Demo.tsx, and exactly one standalone <Name>.tsx"
    );
    rows.push({ slug, status: "INVALID" });
    continue;
  }
  if (files.includes("docs.ts")) {
    fail(slug, "legacy", "SSOT specimen must not keep legacy docs.ts");
  }

  const metaSource = normalize(await readFile(path.join(dir, "meta.ts"), "utf8"));
  validateMeta(slug, metaSource);

  const promptText = await readFile(path.join(dir, "prompt.md"), "utf8");
  if (promptText.trim().length === 0) {
    fail(slug, "payload", "prompt.md is empty");
  }

  const componentFile = standaloneFiles[0];
  const componentSource = normalize(await readFile(path.join(dir, componentFile), "utf8"));
  validatePortableCode(slug, componentFile, componentSource);

  rows.push({ slug, status: problemsBySlug.has(slug) ? "INVALID" : "ssot" });
}

const width = Math.max(...rows.map((row) => row.slug.length), 10);
for (const row of rows) {
  console.log(`  ${row.slug.padEnd(width)}  ${row.status}`);
}

const ssotCount = rows.filter((row) => row.status === "ssot").length;
const invalidCount = rows.filter((row) => row.status === "INVALID").length;
console.log(`\n${rows.length} specimens · ${ssotCount} ssot · ${invalidCount} invalid`);

if (problems.length > 0) {
  console.log("\nProblems:");
  for (const problem of problems) {
    console.log(`  [${problem.kind}] ${problem.slug}: ${problem.message}`);
  }
  process.exit(1);
}

console.log("\nAll specimen docs are valid SSOT.");
