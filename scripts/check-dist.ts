/**
 * Checks on the built package that catch mistakes in how it ships.
 *
 * - No built JS imports CSS: styles ship only as `dist/styles.css`, so
 *   `sideEffects` can stay limited to CSS (`["*.css"]`).
 * - Component entries start with "use client" (for React Server Components);
 *   entries of plain functions and values don't, so server code can call them.
 *
 * Bundle size isn't checked here: it's tracked outside the repo, and judged by
 * what each change buys (see AGENTS.md).
 *
 * Run after `pnpm build`: `node scripts/check-dist.ts`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { clientEntries, entries } from "./entries.ts";

const root = resolve(import.meta.dirname, "..");

function localImports(file: string): string[] {
  const code = readFileSync(file, "utf8");
  const specs = [...code.matchAll(/(?:import|export)\s*(?:[^"';]*?\sfrom\s*)?["']([^"']+)["']/g)];
  return specs.map((m) => m[1]).filter((s) => s.startsWith("."));
}

const failures: string[] = [];

for (const f of readdirSync(join(root, "dist")).filter((f) => f.endsWith(".mjs"))) {
  const css = localImports(join(root, "dist", f)).concat(
    [...readFileSync(join(root, "dist", f), "utf8").matchAll(/["']([^"']+\.css)["']/g)].map(
      (m) => m[1],
    ),
  );
  if (css.some((s) => s.endsWith(".css"))) failures.push(`dist/${f} imports CSS`);
}

for (const [name, source] of Object.entries(entries)) {
  const first = readFileSync(join(root, "dist", `${name}.mjs`), "utf8").split("\n", 1)[0];
  const marked = first === '"use client";';
  if (clientEntries.has(name) !== marked)
    failures.push(
      `dist/${name}.mjs (${source}) ${marked ? "shouldn't" : "should"} start with "use client"`,
    );
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("dist checks passed");
