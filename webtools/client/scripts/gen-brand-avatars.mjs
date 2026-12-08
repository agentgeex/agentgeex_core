#!/usr/bin/env node
/**
 * scripts/gen-brand-avatars.mjs
 * Scans public/brand/avatars and rewrites the BRAND_AVATARS manifest in src/lib/brand-avatars.ts.
 *
 * Usage: node scripts/gen-brand-avatars.mjs
 * When: run once after avatar images (produced by agx_image) land in public/brand/avatars/.
 *       Anything not generated is missing from the list -> components fall back to initials, no 404s.
 *
 * Design notes:
 *   - Only the object body of `export const BRAND_AVATARS` is replaced. The doc block above it and the
 *     resolveBrandAvatar() function below it are left exactly as they are, because they carry hand-written
 *     resolution rules that a generator must not touch.
 *   - Entries are sorted by file name. Keys stay unquoted unless the id is not a valid identifier.
 *   - ANCHOR comments are re-inserted on every run, so regenerating never loses the history notes that were
 *     attached to specific keys.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "src/lib/brand-avatars.ts");
const DIR = path.join(ROOT, "public/brand/avatars");
const EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);

/** Comments re-attached before the given key on every regeneration. */
const ANCHOR_COMMENTS = {
  agx_agentfather: [
    "// ★ 2026-11-11: the 4 built-in platform management agents are prefixed with agx_.",
    "//   the image files were renamed to agx_*.png on 2026-11-11 as well; old and new keys point to the same image.",
  ],
  agx_platform_claudecode: [
    "// ★ 2026-11-11 Feng: the old product name is fully retired, the old id aliases are deleted (no compatibility kept).",
  ],
  agx_host_robert_mac: [
    "// per-host host_manager instances: each host that has its own image is listed here; a host without one",
    "//   still falls back to the shared agx_host avatar inside resolveBrandAvatar().",
  ],
};

function scan() {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => EXTS.has(path.extname(f).toLowerCase()))
    .sort()
    .map((f) => [path.basename(f, path.extname(f)), `/brand/avatars/${f}`]);
}

const rows = scan();
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const lines = [];
for (const [k, v] of rows) {
  for (const c of ANCHOR_COMMENTS[k] || []) lines.push(`  ${c}`);
  lines.push(`  ${IDENT.test(k) ? k : JSON.stringify(k)}: ${JSON.stringify(v)},`);
}
const body = lines.length ? lines.join("\n") : "  // (empty: no images generated yet, everything falls back to initials)";

const MARKER = "export const BRAND_AVATARS: Record<string, string> = {";
const src = fs.readFileSync(OUT, "utf8");
const start = src.indexOf(MARKER);
if (start < 0) {
  console.error(`❌ marker not found in ${path.relative(ROOT, OUT)}: ${MARKER}`);
  process.exit(1);
}
const bodyStart = src.indexOf("\n", start + MARKER.length) + 1;
const bodyEnd = src.indexOf("\n};", bodyStart);
if (bodyEnd < 0) {
  console.error(`❌ object end not found in ${path.relative(ROOT, OUT)}`);
  process.exit(1);
}

const out = src.slice(0, bodyStart) + body + src.slice(bodyEnd);
fs.writeFileSync(OUT, out, "utf8");
console.log(`✅ generated ${path.relative(ROOT, OUT)} — avatars ${rows.length}`);
