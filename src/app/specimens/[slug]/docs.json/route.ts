import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-static";

const SPECIMENS_DIR = path.join(process.cwd(), "src", "specimens");
const SLUG_RE = /^[a-z0-9-]+$/;

export async function generateStaticParams() {
  const entries = await readdir(SPECIMENS_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ slug: entry.name }));
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!SLUG_RE.test(slug)) {
    return NextResponse.json({ error: "Invalid specimen slug" }, { status: 400 });
  }

  const dir = path.join(SPECIMENS_DIR, slug);
  let files: string[];
  try {
    files = await readdir(dir);
  } catch {
    return NextResponse.json({ error: "Specimen not found" }, { status: 404 });
  }

  const componentFile = files.find((f) => f.endsWith(".tsx") && f !== "Demo.tsx");
  if (!componentFile) {
    return NextResponse.json({ error: "Specimen component not found" }, { status: 404 });
  }

  const codePromise = readFile(path.join(dir, componentFile), "utf8");

  const promptPromise = readFile(path.join(dir, "prompt.md"), "utf8").then((text) =>
    text.trim()
  );

  const [prompt, code] = await Promise.all([promptPromise, codePromise]);
  return NextResponse.json({ prompt, code });
}
