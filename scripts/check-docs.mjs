#!/usr/bin/env node
/**
 * Guards the copyable Prompt / code payloads in `src/specimens/<slug>/docs.ts`.
 *
 * The live component is the source of truth for behaviour; `docs.code` is a
 * hand-written standalone port of it. Nothing type-checks those strings, so
 * this script does three things:
 *
 *   1. validates every payload (non-empty, parses as TSX, and only imports
 *      packages a fresh project already has — no `@/` aliases, no relative
 *      paths into this repo);
 *   2. compares each specimen's component file against `docs.lock.json` to
 *      surface docs that were not revisited after the component changed;
 *   3. cross-checks that the registry and the folders on disk agree.
 *
 * Usage:
 *   node scripts/check-docs.mjs          # check, exit 1 on any problem
 *   node scripts/check-docs.mjs --write  # re-record hashes after reviewing docs
 */
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPECIMENS_DIR = path.join(ROOT, "src", "specimens");
const REGISTRY_PATH = path.join(SPECIMENS_DIR, "registry.ts");
const LOCK_PATH = path.join(SPECIMENS_DIR, "docs.lock.json");
const WRITE = process.argv.includes("--write");

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const normalize = (text) => text.replace(/\r\n/g, "\n");

/**
 * A payload is pasted into someone else's project, so it may only rely on
 * packages that project is expected to have. Everything else — `@/` aliases,
 * relative paths back into this repo, app-only hooks — would break on paste.
 */
const ALLOWED_MODULES = new Set(["react", "react-dom", "lucide-react"]);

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

/** Splits a file into plain records so the output is easy to scan. */
const problems = [];
const problemsBySlug = new Map();
const rows = [];

function fail(slug, kind, message) {
  problems.push({ slug, kind, message });
  const kinds = problemsBySlug.get(slug) ?? [];
  kinds.push(kind);
  problemsBySlug.set(slug, kinds);
}

/** Payload problems outrank drift: a broken payload is never "ok". */
function statusFor(slug, driftStatus) {
  return problemsBySlug.has(slug) ? "INVALID" : driftStatus;
}

async function readRegistryKeys() {
  const source = await readFile(REGISTRY_PATH, "utf8");
  const keys = [...source.matchAll(/^ {2}"([a-z0-9-]+)": \{$/gm)].map((m) => m[1]);
  if (keys.length === 0) {
    throw new Error("Could not parse any entries out of registry.ts");
  }
  return keys;
}

async function readLock() {
  try {
    const raw = JSON.parse(await readFile(LOCK_PATH, "utf8"));
    return raw.specimens ?? {};
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

/** Reports syntactic errors only — semantic checks would need the whole project. */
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

const lock = await readLock();
const nextLock = {};

for (const slug of entries) {
  const dir = path.join(SPECIMENS_DIR, slug);
  const files = await readdir(dir);
  const componentFile = files.find((file) => file.endsWith(".tsx"));

  if (!componentFile || !files.includes("docs.ts")) {
    fail(slug, "structure", "expected exactly one .tsx component and a docs.ts");
    rows.push({ slug, status: "INVALID" });
    continue;
  }

  let docs;
  try {
    ({ docs } = await import(pathToFileURL(path.join(dir, "docs.ts")).href));
  } catch (error) {
    fail(slug, "structure", `docs.ts failed to load: ${error.message}`);
    rows.push({ slug, status: "INVALID" });
    continue;
  }

  if (typeof docs?.prompt !== "string" || docs.prompt.trim().length === 0) {
    fail(slug, "payload", "prompt is missing or empty");
  }
  if (typeof docs?.code !== "string" || docs.code.trim().length === 0) {
    fail(slug, "payload", "code is missing or empty");
  }

  if (typeof docs?.code === "string") {
    const diagnostics = syntaxErrors(docs.code, componentFile);
    for (const diagnostic of diagnostics.slice(0, 3)) {
      fail(slug, "syntax", formatDiagnostic(diagnostic));
    }

    for (const specifier of moduleSpecifiers(docs.code)) {
      if (ALLOWED_MODULES.has(specifier)) continue;
      fail(
        slug,
        "portability",
        `code imports "${specifier}" — only ${[...ALLOWED_MODULES].join(", ")} are safe to assume`
      );
    }
  }

  const componentSource = normalize(await readFile(path.join(dir, componentFile), "utf8"));
  const componentHash = sha256(componentSource);
  const docsHash = sha256(normalize(`${docs?.prompt ?? ""}\u0000${docs?.code ?? ""}`));

  nextLock[slug] = { component: componentFile, componentHash, docsHash };

  const previous = lock[slug];
  if (!previous) {
    rows.push({ slug, status: statusFor(slug, "NEW") });
    continue;
  }
  if (previous.componentHash === componentHash) {
    rows.push({ slug, status: statusFor(slug, "ok") });
    continue;
  }
  const docsTouched = previous.docsHash !== docsHash;
  rows.push({ slug, status: statusFor(slug, docsTouched ? "UNREVIEWED" : "STALE") });
  fail(
    slug,
    "drift",
    docsTouched
      ? "component changed and docs were edited — re-sync after reviewing"
      : "component changed but docs were not touched since the last sync"
  );
}

for (const slug of Object.keys(lock).filter((key) => !entries.includes(key))) {
  fail(slug, "drift", "docs.lock.json still lists a specimen that no longer exists");
}

const width = Math.max(...rows.map((row) => row.slug.length), 10);
for (const row of rows) {
  console.log(`  ${row.slug.padEnd(width)}  ${row.status}`);
}

const counts = rows.reduce((acc, row) => {
  acc[row.status] = (acc[row.status] ?? 0) + 1;
  return acc;
}, {});
console.log(
  `\n${rows.length} specimens · ${counts.ok ?? 0} ok · ${counts.NEW ?? 0} new · ${
    counts.STALE ?? 0
  } stale · ${counts.UNREVIEWED ?? 0} unreviewed · ${counts.INVALID ?? 0} invalid`
);

if (problems.length > 0) {
  console.log("\nProblems:");
  for (const problem of problems) {
    console.log(`  [${problem.kind}] ${problem.slug}: ${problem.message}`);
  }
}

if (WRITE) {
  const blocking = problems.filter((problem) => problem.kind !== "drift");
  if (blocking.length > 0) {
    console.log("\nRefusing to write the lock file while payload problems remain.");
    process.exit(1);
  }
  const sorted = Object.fromEntries(
    Object.entries(nextLock).sort(([a], [b]) => a.localeCompare(b))
  );
  const payload = {
    $comment: "Generated by `npm run docs:sync`. Re-run it after reviewing docs.ts.",
    specimens: sorted,
  };
  await writeFile(LOCK_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`\nWrote ${path.relative(ROOT, LOCK_PATH)} (${Object.keys(sorted).length} entries).`);
  process.exit(0);
}

if (problems.length > 0) {
  console.log("\nFix the problems above, then run `npm run docs:sync`.");
  process.exit(1);
}

console.log("\nAll specimen docs are in sync.");
