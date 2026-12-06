# C9 Tactical Scout

[![CI](https://github.com/xgbtxy/c9-tactical-scout/actions/workflows/ci.yml/badge.svg)](https://github.com/xgbtxy/c9-tactical-scout/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-0f766e.svg)](./package.json)

Deterministic **Fearless Draft & Macro Scouting** toolkit for esports-style series (BO3/BO5): an engine, a dependency-free MCP tool server, and an interactive browser workbench.

**Live workbench:** https://xgbtxy.github.io/c9-tactical-scout/

> All champions, roles and counters are **synthetic fixtures** (invented names, a transparent style ring). No third-party artwork, logos, rosters or real-player data. Not affiliated with any game publisher or team.

## What it does
- **Fearless rules, fail-closed** – any champion picked in a prior game of the series is locked for both teams; illegal re-picks, banned picks, role clashes and over-bans are rejected with a reason.
- **Macro scouting** – per-team tempo (early/mid/late spike mix), per-role pool pressure, flexible-pick pool, locked list.
- **Transparent recommendations** – counter edge (style ring) + spike balance + role flexibility, deterministic tie-break, every score carries a trace.
- **MCP server** – `draft_recommend`, `macro_scout_series`, `verify_series_rules` over newline-delimited JSON-RPC (stdio), zero runtime dependencies.
- **Workbench** – `docs/index.html` runs the *same* engine in the browser (`docs/engine.js` is generated from the TypeScript source and byte-sync tested).

## Use
```bash
npm install        # dev tools only (typescript, @types/node)
npm run typecheck
npm test           # 30+ deterministic tests incl. negative controls
npm run build      # regenerate docs/engine.js
npm run mcp        # stdio MCP server (Node 22+)
```
MCP client config:
```json
{ "mcpServers": { "c9-tactical-scout": { "command": "node", "args": ["src/mcp/server.ts"] } } }
```

## Optional integrations (not shipped)
Real pro-match data (e.g. a GRID-style API) or JetBrains IDE tooling could feed `Series` objects into the engine; this repo ships only synthetic fixtures and makes no live data claims.

## Support

If this toolkit is useful, please consider starring the repo on GitHub.  
More tools & notes: [xgbtxy.github.io](https://xgbtxy.github.io/) · MIT open-source (always free) — [Sponsor / Tip](https://xgbtxy.github.io/tip.html).

MIT licensed.
