// Minimal dependency-free MCP server (newline-delimited JSON-RPC 2.0 over stdio).
import { draftRecommend, banRecommend, macroScout, verifySeriesRules, ROLES, TEAMS } from "../draft/fearless_engine.ts";
import type { Series, Team, Role } from "../draft/fearless_engine.ts";

const seriesSchema = {
  type: "object",
  properties: {
    format: { enum: ["BO3", "BO5"] },
    games: { type: "array", items: { type: "object" } },
  },
  required: ["format", "games"],
};

export const TOOLS = [
  {
    name: "draft_recommend",
    description: "Deterministic pick (or ban when role omitted) recommendations under Fearless locks.",
    inputSchema: {
      type: "object",
      properties: { series: seriesSchema, team: { enum: TEAMS }, role: { enum: ROLES }, limit: { type: "number" } },
      required: ["series", "team"],
    },
  },
  {
    name: "macro_scout_series",
    description: "Macro scouting report: locked champions, role pool pressure, flex pool, tempo per team.",
    inputSchema: { type: "object", properties: { series: seriesSchema }, required: ["series"] },
  },
  {
    name: "verify_series_rules",
    description: "Replay a series and list every Fearless/ban/role rule violation (fail-closed).",
    inputSchema: { type: "object", properties: { series: seriesSchema }, required: ["series"] },
  },
];

interface Req { jsonrpc?: string; id?: number | string | null; method?: string; params?: any }

const text = (v: unknown, isError = false) => ({ content: [{ type: "text", text: JSON.stringify(v) }], isError });

function callTool(name: string, args: any) {
  const series = args?.series as Series;
  if (!series || typeof series !== "object") return text({ error: "series required" }, true);
  switch (name) {
    case "draft_recommend": {
      const r = args.role
        ? draftRecommend(series, args.team as Team, args.role as Role, args.limit ?? 3)
        : banRecommend(series, args.team as Team, args.limit ?? 3);
      return r.ok ? text({ kind: args.role ? "pick" : "ban", recommendations: r.value }) : text({ error: r.error }, true);
    }
    case "macro_scout_series":
      return verifySeriesRules(series).valid ? text(macroScout(series)) : text({ error: "series invalid", ...verifySeriesRules(series) }, true);
    case "verify_series_rules":
      return text(verifySeriesRules(series));
    default:
      return null;
  }
}

/** Returns a JSON-RPC response object, or null for notifications. */
export function handle(req: Req): object | null {
  const id = req.id ?? null;
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (!req || req.jsonrpc !== "2.0" || typeof req.method !== "string") return fail(-32600, "invalid request");
  if (req.id === undefined) return null; // notification
  switch (req.method) {
    case "initialize":
      return reply({
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "c9-tactical-scout", version: "0.1.0" },
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      const r = callTool(req.params?.name, req.params?.arguments);
      return r ? reply(r) : fail(-32602, `unknown tool: ${req.params?.name}`);
    }
    default:
      return fail(-32601, `method not found: ${req.method}`);
  }
}

export function handleLine(line: string): string | null {
  let req: Req;
  try { req = JSON.parse(line); } catch { return JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }); }
  const res = handle(req);
  return res ? JSON.stringify(res) : null;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!)) {
  let buf = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d: string) => {
    buf += d;
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) { const out = handleLine(line); if (out) process.stdout.write(out + "\n"); }
    }
  });
}
