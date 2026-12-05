import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../src/draft/fearless_engine.ts";
import { handle, handleLine, TOOLS } from "../src/mcp/server.ts";
import { buildEngine } from "../scripts/build_docs.mjs";

const G1 = {
  blue: [["aurex", "top"], ["garrow", "jungle"], ["lumora", "mid"], ["quill", "bot"], ["vesper", "support"]],
  red: [["brannoch", "top"], ["helvyn", "jungle"], ["nyxen", "mid"], ["tamsin", "bot"], ["xandre", "support"]],
};
function fill(s, g) {
  for (const team of ["blue", "red"])
    for (const [c, r] of g[team]) {
      const x = E.pick(s, team, c, r);
      assert.ok(x.ok, x.error);
      s = x.value;
    }
  return s;
}
const afterG1 = () => {
  const r = E.finishGame(fill(E.newSeries("BO3"), G1), "blue");
  assert.ok(r.ok, r.error);
  return r.value;
};

test("fixture pool has 30 unique synthetic champions", () => {
  assert.equal(E.CHAMPIONS.length, 30);
  assert.equal(new Set(E.CHAMPIONS.map((c) => c.id)).size, 30);
});
test("every role has at least 8 champions", () => {
  for (const r of E.ROLES) assert.ok(E.CHAMPIONS.filter((c) => c.roles.includes(r)).length >= 8, r);
});
test("style ring: each style beats two and loses to two", () => {
  for (const s of Object.keys(E.BEATS)) {
    assert.equal(E.BEATS[s].length, 2);
    assert.equal(Object.keys(E.BEATS).filter((o) => E.BEATS[o].includes(s)).length, 2);
  }
});
test("styleEdge is antisymmetric", () => {
  for (const a of Object.keys(E.BEATS)) for (const b of Object.keys(E.BEATS)) assert.equal(E.styleEdge(a, b) + E.styleEdge(b, a), 0);
});
test("winsNeeded / maxGames", () => {
  assert.equal(E.winsNeeded("BO3"), 2); assert.equal(E.winsNeeded("BO5"), 3);
  assert.equal(E.maxGames("BO3"), 3); assert.equal(E.maxGames("BO5"), 5);
});
test("legal pick succeeds and does not mutate input", () => {
  const s = E.newSeries("BO3");
  const r = E.pick(s, "blue", "aurex", "top");
  assert.ok(r.ok);
  assert.equal(s.games[0].picks.length, 0);
  assert.equal(r.value.games[0].picks.length, 1);
});
test("unknown champion rejected", () => assert.equal(E.pick(E.newSeries("BO3"), "blue", "nope", "top").ok, false));
test("wrong role rejected", () => assert.match(E.pick(E.newSeries("BO3"), "blue", "aurex", "mid").error, /cannot play/));
test("duplicate role per team rejected", () => {
  const s = E.pick(E.newSeries("BO3"), "blue", "aurex", "top").value;
  assert.match(E.pick(s, "blue", "brannoch", "top").error, /already has/);
});
test("same champion twice in one game rejected", () => {
  const s = E.pick(E.newSeries("BO3"), "blue", "aurex", "top").value;
  assert.match(E.pick(s, "red", "aurex", "top").error, /already picked/);
});
test("banned champion cannot be picked", () => {
  const s = E.ban(E.newSeries("BO3"), "red", "aurex").value;
  assert.match(E.pick(s, "blue", "aurex", "top").error, /banned/);
});
test("max 5 bans per team", () => {
  let s = E.newSeries("BO3");
  for (const c of ["aurex", "calder", "dunmar", "embrel", "fenwick"]) s = E.ban(s, "blue", c).value;
  assert.match(E.ban(s, "blue", "ithren").error, /no bans left/);
});
test("NEGATIVE: Fearless-locked pick in game 2 is rejected (blue's own pick)", () => {
  const r = E.pick(afterG1(), "blue", "aurex", "top");
  assert.equal(r.ok, false); assert.match(r.error, /fearless-locked/);
});
test("NEGATIVE: Fearless lock applies to the opponent too", () => {
  const r = E.pick(afterG1(), "red", "lumora", "mid");
  assert.equal(r.ok, false); assert.match(r.error, /fearless-locked/);
});
test("NEGATIVE: banning a locked champion rejected", () => {
  assert.equal(E.ban(afterG1(), "blue", "quill").ok, false);
});
test("lockedList is sorted and has 10 entries after game 1", () => {
  const l = E.lockedList(afterG1());
  assert.equal(l.length, 10); assert.deepEqual(l, [...l].sort());
});
test("finishGame rejects incomplete game", () => assert.equal(E.finishGame(E.newSeries("BO3"), "blue").ok, false));
test("series ends at 2 wins in BO3 (no extra game appended)", () => {
  let s = afterG1();
  const G2 = {
    blue: [["calder", "top"], ["ithren", "jungle"], ["morrow", "mid"], ["rasken", "bot"], ["zephra", "support"]],
    red: [["dunmar", "top"], ["kelda", "jungle"], ["orsolo", "mid"], ["sorrel", "bot"], ["wynne", "support"]],
  };
  s = fill(s, G2);
  const r = E.finishGame(s, "blue");
  assert.ok(r.ok); assert.equal(r.value.games.length, 2); assert.ok(E.seriesOver(r.value));
});
test("pool shrinks across games (locked picks leave availableFor)", () => {
  const before = E.availableFor(E.newSeries("BO3")).length;
  assert.equal(E.availableFor(afterG1()).length, before - 10);
});
test("spikeCounts totals match pick count", () => {
  const c = E.spikeCounts(fill(E.newSeries("BO3"), G1).games[0].picks);
  assert.equal(c.early + c.mid + c.late, 10);
});
test("draftRecommend is deterministic and excludes locked", () => {
  const s = afterG1();
  const a = E.draftRecommend(s, "blue", "top", 5), b = E.draftRecommend(s, "blue", "top", 5);
  assert.deepEqual(a, b);
  const locked = E.lockedSet(s);
  for (const r of a.value) assert.ok(!locked.has(r.champ));
});
test("draftRecommend prefers a counter to the enemy pick", () => {
  let s = E.pick(E.newSeries("BO3"), "red", "tamsin", "bot").value; // split
  const r = E.draftRecommend(s, "blue", "bot", 10).value;
  const dive = r.find((x) => x.champ === "ulvar"), poke = r.find((x) => x.champ === "quill");
  assert.ok(dive.score > poke.score); // dive beats split, split beats poke
  assert.ok(dive.trace.some((t) => t.includes("dive vs tamsin")));
  assert.ok(poke.trace.some((t) => t.startsWith("-2")));
});
test("draftRecommend rejects filled role", () => {
  const s = E.pick(E.newSeries("BO3"), "blue", "aurex", "top").value;
  assert.equal(E.draftRecommend(s, "blue", "top").ok, false);
});
test("banRecommend is deterministic, bounded and respects limit", () => {
  const s = E.pick(E.newSeries("BO3"), "blue", "garrow", "jungle").value;
  const a = E.banRecommend(s, "blue", 4);
  assert.equal(a.value.length, 4); assert.deepEqual(a, E.banRecommend(s, "blue", 4));
});
test("macroScout reports tempo and locked list", () => {
  const m = E.macroScout(afterG1());
  assert.equal(m.locked.length, 10); assert.equal(m.tempo.length, 2);
  for (const t of m.tempo) assert.equal(t.tempo, t.early * 3 + t.mid * 2 + t.late);
});
test("verifySeriesRules accepts a legal series", () => assert.deepEqual(E.verifySeriesRules(afterG1()), { valid: true, violations: [] }));
test("NEGATIVE: verifySeriesRules flags forged re-pick", () => {
  const s = JSON.parse(JSON.stringify(afterG1()));
  s.games[1].picks.push({ team: "red", champ: "aurex", role: "top" });
  const v = E.verifySeriesRules(s);
  assert.equal(v.valid, false); assert.ok(v.violations.some((x) => x.includes("fearless-locked")));
});
test("NEGATIVE: verifySeriesRules flags malformed / overlong series", () => {
  assert.equal(E.verifySeriesRules(null).valid, false);
  const s = E.newSeries("BO3"); s.games = [1, 2, 3, 4].map(() => ({ bans: { blue: [], red: [] }, picks: [] }));
  assert.equal(E.verifySeriesRules(s).valid, false);
});
test("MCP: initialize, tools/list, notification", () => {
  assert.equal(handle({ jsonrpc: "2.0", id: 1, method: "initialize" }).result.serverInfo.name, "c9-tactical-scout");
  assert.deepEqual(handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }).result.tools.map((t) => t.name), ["draft_recommend", "macro_scout_series", "verify_series_rules"]);
  assert.equal(TOOLS.length, 3);
  assert.equal(handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
});
test("MCP: tools/call verify and recommend; errors fail closed", () => {
  const call = (name, args) => handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } });
  const series = afterG1();
  const v = JSON.parse(call("verify_series_rules", { series }).result.content[0].text);
  assert.equal(v.valid, true);
  const r = call("draft_recommend", { series, team: "blue", role: "top" }).result;
  assert.equal(r.isError, false);
  const bad = call("draft_recommend", { series, team: "green", role: "top" }).result;
  assert.equal(bad.isError, true);
  assert.equal(call("nope", { series }).error.code, -32602);
  assert.equal(handle({ jsonrpc: "2.0", id: 4, method: "x" }).error.code, -32601);
  assert.equal(JSON.parse(handleLine("{bad")).error.code, -32700);
});
test("browser engine is byte-synced with TypeScript source", () => {
  assert.equal(readFileSync(new URL("../docs/engine.js", import.meta.url), "utf8"), buildEngine());
});
test("repo is generic: no third-party artwork references in docs", () => {
  const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
  assert.ok(!/<img\b/i.test(html));
});


