// Deterministic Fearless Draft & Macro Scouting engine.
// All champions below are SYNTHETIC fixtures (invented names, no third-party assets).
// Erasable TypeScript only: this file is type-stripped to docs/engine.js for the browser.

export type Role = "top" | "jungle" | "mid" | "bot" | "support";
export type Team = "blue" | "red";
export type Spike = "early" | "mid" | "late";
export type Style = "dive" | "poke" | "siege" | "sustain" | "split";
export type Format = "BO3" | "BO5";

export interface Champion {
  id: string;
  name: string;
  roles: Role[];
  style: Style;
  spike: Spike;
}
export interface Pick { team: Team; champ: string; role: Role }
export interface Game {
  bans: { blue: string[]; red: string[] };
  picks: Pick[];
  winner?: Team;
}
export interface Series { format: Format; games: Game[] }
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const ROLES: Role[] = ["top", "jungle", "mid", "bot", "support"];
export const TEAMS: Team[] = ["blue", "red"];
export const MAX_BANS = 5;

// Style ring: each style beats exactly two others (transparent counter model).
export const BEATS: Record<Style, Style[]> = {
  dive: ["poke", "split"],
  poke: ["siege", "sustain"],
  siege: ["dive", "split"],
  sustain: ["dive", "siege"],
  split: ["poke", "sustain"],
};

const C = (id: string, roles: Role[], style: Style, spike: Spike): Champion => ({
  id, name: id[0].toUpperCase() + id.slice(1), roles, style, spike,
});

export const CHAMPIONS: Champion[] = [
  C("aurex", ["top"], "split", "late"),
  C("brannoch", ["top", "jungle"], "dive", "early"),
  C("calder", ["top", "mid"], "siege", "mid"),
  C("dunmar", ["top"], "sustain", "mid"),
  C("embrel", ["top", "support"], "sustain", "late"),
  C("fenwick", ["top", "jungle"], "split", "early"),
  C("garrow", ["jungle"], "dive", "early"),
  C("helvyn", ["jungle", "mid"], "poke", "mid"),
  C("ithren", ["jungle"], "siege", "late"),
  C("jorvik", ["jungle", "top"], "sustain", "early"),
  C("kelda", ["jungle", "support"], "dive", "mid"),
  C("lumora", ["mid"], "poke", "late"),
  C("morrow", ["mid", "bot"], "siege", "mid"),
  C("nyxen", ["mid"], "dive", "early"),
  C("orsolo", ["mid", "top"], "split", "mid"),
  C("pelham", ["mid", "support"], "poke", "early"),
  C("quill", ["bot"], "poke", "late"),
  C("rasken", ["bot", "mid"], "siege", "late"),
  C("sorrel", ["bot"], "sustain", "mid"),
  C("tamsin", ["bot"], "split", "early"),
  C("ulvar", ["bot", "support"], "dive", "mid"),
  C("vesper", ["support"], "sustain", "late"),
  C("wynne", ["support", "mid"], "poke", "mid"),
  C("xandre", ["support"], "siege", "early"),
  C("yrsa", ["support", "jungle"], "dive", "early"),
  C("zephra", ["support", "bot"], "split", "late"),
  C("alvane", ["top", "bot"], "poke", "mid"),
  C("bexley", ["jungle", "bot"], "split", "late"),
  C("corvin", ["mid", "jungle"], "sustain", "early"),
  C("drystan", ["top", "mid"], "dive", "late"),
];

const BY_ID: Record<string, Champion> = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]));
export const getChampion = (id: string): Champion | undefined => BY_ID[id];

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const err = <T>(error: string): Result<T> => ({ ok: false, error });

export function newSeries(format: Format): Series {
  return { format, games: [{ bans: { blue: [], red: [] }, picks: [] }] };
}

export const winsNeeded = (f: Format): number => (f === "BO3" ? 2 : 3);
export const maxGames = (f: Format): number => (f === "BO3" ? 3 : 5);

export function score(series: Series): { blue: number; red: number } {
  const s = { blue: 0, red: 0 };
  for (const g of series.games) if (g.winner) s[g.winner]++;
  return s;
}

/** Champions picked in any COMPLETED-or-prior game (index < upTo) are locked for both teams. */
export function lockedSet(series: Series, upTo: number = series.games.length - 1): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < upTo && i < series.games.length; i++)
    for (const p of series.games[i].picks) out.add(p.champ);
  return out;
}

export function lockedList(series: Series): string[] {
  return [...lockedSet(series)].sort();
}

function validatePickIn(series: Series, gi: number, p: Pick): Result<true> {
  const g = series.games[gi];
  const champ = getChampion(p.champ);
  if (!champ) return err(`unknown champion: ${p.champ}`);
  if (!TEAMS.includes(p.team)) return err(`unknown team: ${p.team}`);
  if (!ROLES.includes(p.role)) return err(`unknown role: ${p.role}`);
  if (lockedSet(series, gi).has(p.champ)) return err(`fearless-locked: ${p.champ} was picked in a prior game`);
  if (g.bans.blue.includes(p.champ) || g.bans.red.includes(p.champ)) return err(`banned this game: ${p.champ}`);
  if (g.picks.some((x) => x.champ === p.champ)) return err(`already picked this game: ${p.champ}`);
  if (!champ.roles.includes(p.role)) return err(`${p.champ} cannot play ${p.role}`);
  if (g.picks.some((x) => x.team === p.team && x.role === p.role)) return err(`${p.team} already has a ${p.role}`);
  if (g.winner) return err("game already finished");
  return ok(true);
}

function validateBanIn(series: Series, gi: number, team: Team, champ: string): Result<true> {
  const g = series.games[gi];
  if (!getChampion(champ)) return err(`unknown champion: ${champ}`);
  if (!TEAMS.includes(team)) return err(`unknown team: ${team}`);
  if (lockedSet(series, gi).has(champ)) return err(`fearless-locked: ${champ} cannot be banned (already unavailable)`);
  if (g.bans.blue.includes(champ) || g.bans.red.includes(champ)) return err(`already banned: ${champ}`);
  if (g.picks.some((x) => x.champ === champ)) return err(`already picked this game: ${champ}`);
  if (g.bans[team].length >= MAX_BANS) return err(`${team} has no bans left`);
  if (g.winner) return err("game already finished");
  return ok(true);
}

const clone = (s: Series): Series => JSON.parse(JSON.stringify(s));

export function pick(series: Series, team: Team, champ: string, role: Role): Result<Series> {
  const gi = series.games.length - 1;
  const v = validatePickIn(series, gi, { team, champ, role });
  if (!v.ok) return err(v.error);
  const s = clone(series);
  s.games[gi].picks.push({ team, champ, role });
  return ok(s);
}

export function ban(series: Series, team: Team, champ: string): Result<Series> {
  const gi = series.games.length - 1;
  const v = validateBanIn(series, gi, team, champ);
  if (!v.ok) return err(v.error);
  const s = clone(series);
  s.games[gi].bans[team].push(champ);
  return ok(s);
}

export function finishGame(series: Series, winner: Team): Result<Series> {
  const gi = series.games.length - 1;
  const g = series.games[gi];
  if (!TEAMS.includes(winner)) return err(`unknown team: ${winner}`);
  if (g.winner) return err("game already finished");
  if (g.picks.length < 10) return err("game incomplete: need 10 picks");
  const s = clone(series);
  s.games[gi].winner = winner;
  const sc = score(s);
  if (sc.blue >= winsNeeded(s.format) || sc.red >= winsNeeded(s.format)) return ok(s); // series over
  if (s.games.length >= maxGames(s.format)) return err("no games left");
  s.games.push({ bans: { blue: [], red: [] }, picks: [] });
  return ok(s);
}

export function seriesOver(series: Series): boolean {
  const sc = score(series);
  return sc.blue >= winsNeeded(series.format) || sc.red >= winsNeeded(series.format);
}

/** Replays a series from raw data and reports every rule violation (fail-closed). */
export function verifySeriesRules(input: Series): { valid: boolean; violations: string[] } {
  const violations: string[] = [];
  if (!input || (input.format !== "BO3" && input.format !== "BO5") || !Array.isArray(input.games))
    return { valid: false, violations: ["malformed series"] };
  if (input.games.length === 0 || input.games.length > maxGames(input.format))
    violations.push(`game count ${input.games.length} outside 1..${maxGames(input.format)}`);
  const replay: Series = { format: input.format, games: [] };
  const need = winsNeeded(input.format);
  const wins = { blue: 0, red: 0 };
  input.games.forEach((g, gi) => {
    if (gi > 0 && !input.games[gi - 1].winner) violations.push(`game ${gi + 1} started before game ${gi} finished`);
    if (wins.blue >= need || wins.red >= need) violations.push(`game ${gi + 1} played after series decided`);
    replay.games.push({ bans: { blue: [], red: [] }, picks: [], winner: undefined });
    for (const team of TEAMS)
      for (const c of g.bans?.[team] ?? []) {
        const v = validateBanIn(replay, gi, team, c);
        if (!v.ok) violations.push(`game ${gi + 1}: ${v.error}`);
        else replay.games[gi].bans[team].push(c);
      }
    for (const p of g.picks ?? []) {
      const v = validatePickIn(replay, gi, p);
      if (!v.ok) violations.push(`game ${gi + 1}: ${v.error}`);
      else replay.games[gi].picks.push({ ...p });
    }
    if (g.winner) {
      replay.games[gi].winner = g.winner;
      if ((g.picks ?? []).length < 10) violations.push(`game ${gi + 1}: finished with fewer than 10 picks`);
      if (g.winner === "blue" || g.winner === "red") wins[g.winner]++;
      else violations.push(`game ${gi + 1}: unknown winner`);
    }
  });
  return { valid: violations.length === 0, violations };
}

/** Champions still selectable for a given role in the current game. */
export function availableFor(series: Series, role?: Role): Champion[] {
  const gi = series.games.length - 1;
  const g = series.games[gi];
  const locked = lockedSet(series, gi);
  const taken = new Set([...g.bans.blue, ...g.bans.red, ...g.picks.map((p) => p.champ)]);
  return CHAMPIONS.filter((c) => !locked.has(c.id) && !taken.has(c.id) && (!role || c.roles.includes(role)));
}

export function styleEdge(mine: Style, theirs: Style): number {
  if (BEATS[mine].includes(theirs)) return 2;
  if (BEATS[theirs].includes(mine)) return -2;
  return 0;
}

export function spikeCounts(picks: Pick[]): Record<Spike, number> {
  const out: Record<Spike, number> = { early: 0, mid: 0, late: 0 };
  for (const p of picks) out[getChampion(p.champ)!.spike]++;
  return out;
}

export interface Rec {
  champ: string;
  score: number;
  trace: string[];
}

/** Deterministic pick recommendation: counter edge + composition balance + flex value; ties by id. */
export function draftRecommend(series: Series, team: Team, role: Role, limit = 3): Result<Rec[]> {
  if (!TEAMS.includes(team)) return err(`unknown team: ${team}`);
  if (!ROLES.includes(role)) return err(`unknown role: ${role}`);
  const g = series.games[series.games.length - 1];
  if (g.picks.some((p) => p.team === team && p.role === role)) return err(`${team} already has a ${role}`);
  const enemy = g.picks.filter((p) => p.team !== team);
  const mine = g.picks.filter((p) => p.team === team);
  const mineSpikes = spikeCounts(mine);
  const recs: Rec[] = availableFor(series, role).map((c) => {
    const trace: string[] = [];
    let s = 0;
    for (const e of enemy) {
      const edge = styleEdge(c.style, getChampion(e.champ)!.style);
      if (edge) { s += edge; trace.push(`${edge > 0 ? "+" : ""}${edge} ${c.style} vs ${e.champ}`); }
    }
    const balance = mineSpikes[c.spike] === 0 ? 2 : mineSpikes[c.spike] >= 3 ? -2 : 0;
    if (balance) trace.push(`${balance > 0 ? "+" : ""}${balance} ${c.spike} spike balance`);
    s += balance;
    const flex = c.roles.length > 1 ? 1 : 0;
    if (flex) { s += flex; trace.push("+1 role flexibility"); }
    return { champ: c.id, score: s, trace };
  });
  recs.sort((a, b) => b.score - a.score || (a.champ < b.champ ? -1 : 1));
  return ok(recs.slice(0, limit));
}

/** Deterministic ban recommendation: threats to our team's picks/needs among remaining pool. */
export function banRecommend(series: Series, team: Team, limit = 3): Result<Rec[]> {
  if (!TEAMS.includes(team)) return err(`unknown team: ${team}`);
  const g = series.games[series.games.length - 1];
  if (g.bans[team].length >= MAX_BANS) return err(`${team} has no bans left`);
  const mine = g.picks.filter((p) => p.team === team);
  const recs: Rec[] = availableFor(series).map((c) => {
    const trace: string[] = [];
    let s = 0;
    for (const m of mine) {
      const edge = styleEdge(c.style, getChampion(m.champ)!.style);
      if (edge > 0) { s += edge; trace.push(`+${edge} ${c.style} threatens ${m.champ}`); }
    }
    if (c.roles.length > 1) { s += 1; trace.push("+1 flex threat"); }
    if (c.spike === "late") { s += 0.5; trace.push("+0.5 late-game scaling"); }
    return { champ: c.id, score: s, trace };
  });
  recs.sort((a, b) => b.score - a.score || (a.champ < b.champ ? -1 : 1));
  return ok(recs.slice(0, limit));
}

export interface TempoRow { team: Team; early: number; mid: number; late: number; tempo: number }
export interface ScoutReport {
  format: Format;
  score: { blue: number; red: number };
  locked: string[];
  poolByRole: Record<Role, number>;
  flexPool: string[];
  tempo: TempoRow[];
  warnings: string[];
}

/** Macro scouting: tempo per team (cumulative over series), per-role pool pressure, flex pool. */
export function macroScout(series: Series): ScoutReport {
  const poolByRole = {} as Record<Role, number>;
  const warnings: string[] = [];
  for (const r of ROLES) {
    poolByRole[r] = availableFor(series, r).length;
    if (poolByRole[r] <= 3) warnings.push(`pool pressure: only ${poolByRole[r]} ${r} champions remain`);
  }
  const tempo: TempoRow[] = TEAMS.map((team) => {
    const all = series.games.flatMap((g) => g.picks.filter((p) => p.team === team));
    const c = spikeCounts(all);
    return { team, ...c, tempo: c.early * 3 + c.mid * 2 + c.late * 1 };
  });
  const flexPool = availableFor(series).filter((c) => c.roles.length > 1).map((c) => c.id).sort();
  return { format: series.format, score: score(series), locked: lockedList(series), poolByRole, flexPool, tempo, warnings };
}
