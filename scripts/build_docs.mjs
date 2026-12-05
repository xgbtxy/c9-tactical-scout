// Generates docs/engine.js by type-stripping the engine (byte-synced; verified by tests).
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
export function buildEngine() {
  const src = readFileSync(new URL("../src/draft/fearless_engine.ts", import.meta.url), "utf8");
  return stripTypeScriptTypes(src, { mode: "strip" });
}
if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build_docs.mjs")) {
  writeFileSync(new URL("../docs/engine.js", import.meta.url), buildEngine());
  console.log("docs/engine.js written");
}
