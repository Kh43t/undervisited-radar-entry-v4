// Undervisited Radar — v4 entry.
// Picks the eligible games most likely to reach 100,000 visits in the 30 days
// after the snapshot, ranked by a single "outlook" score. The number of picks
// adapts to the week's climate, read off the established games: in a dead week
// nothing is picked at all.
//
// Method, in brief:
//  - Climate: for every game with 25,000+ visits, compare its mean daily
//    visits over the last 3 days with its mean over the first 3 days of the
//    14-day window. The median of that ratio across established games, plus
//    the share of them still growing, tells us which kind of week this is:
//    dead (median < 0.84 and growers < 0.17), quiet (median < 0.97), normal,
//    or viral (median > 1.15 and growers > 0.6).
//  - Outlook per eligible game: a weighted sum of
//      * trend — the log-linear slope of daily visits over the last 7 days,
//        capped and bent down past 0.25/day (explosive slopes are noise);
//      * recent level — log10 of the mean of the last 3 days;
//      * staying power — favorites share (capped at 0.12) and session
//        length (capped at 13 min);
//      * age band — young games score best, games 90+ days old score worst;
//      * spike bonus — a moderate one-day spike (2x-8x the median day) on a
//        game old enough to have a real median.
//  - Pick count by climate: dead 0, quiet 2, normal 5, viral 10. Fewer picks
//    in quiet weeks matters: with only 2-3 breakouts, extra picks dilute the
//    score faster than they can add to it.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

type Game = {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
};

function mean(xs: number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return xs.length ? s / xs.length : 0;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 1;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

// Log-linear slope of daily visits over the last `window` days.
function logSlope(days: number[], window: number): number {
  const ys = days.slice(-window).map((v) => Math.log(Math.max(1, v)));
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  let my = 0;
  for (const y of ys) my += y;
  my /= n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mx) * (ys[i] - my);
    den += (i - mx) * (i - mx);
  }
  return den === 0 ? 0 : num / den;
}

function outlook(g: Game): number {
  const d = g.daily_visits;
  const recent = mean(d.slice(-3));
  const raw = logSlope(d, 7);
  // Hump-shaped trend term: steady growth is gold, a vertical launch is noise.
  const trend = Math.min(raw, 0.2) - 2 * Math.max(0, raw - 0.25);
  const level = Math.log10(recent + 1);
  const favShare = Math.min(g.favorites / Math.max(1, g.visits), 0.12) / 0.12;
  const session = Math.min(g.avg_session_min, 13) / 13;
  const age = g.days_since_release;
  const ageBand = age < 14 ? 1 : age < 30 ? 0.75 : age < 90 ? 0.45 : -3;
  const med = median(d);
  const spike = med > 0 && d.length >= 14 ? Math.max(...d) / med : 0;
  const spikeBonus = age >= 14 && spike >= 2 && spike < 8 ? 1 : 0;
  return (
    2 * trend +
    0.5 * level +
    0.3 * favShare +
    0.2 * session +
    0.3 * ageBand +
    0.3 * spikeBonus
  );
}

function main(): void {
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const inFile = readdirSync(inDir).find((f) => f.endsWith(".in"));
  if (!inFile) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "answer.out"), JSON.stringify({ ranked: [] }));
    return;
  }
  const snap = JSON.parse(readFileSync(join(inDir, inFile), "utf8")) as {
    games: Game[];
  };
  const games = snap.games ?? [];

  // --- week climate from the established games (25,000+ visits) ---
  const ratios: number[] = [];
  for (const g of games) {
    if (g.visits < 25000) continue;
    const d = g.daily_visits;
    const early = mean(d.slice(0, 3));
    const late = mean(d.slice(-3));
    ratios.push(late / Math.max(1, early));
  }
  const medRatio = ratios.length ? median(ratios) : 1;
  const growers = ratios.length
    ? ratios.filter((r) => r > 1.05).length / ratios.length
    : 0;

  let pickCount: number;
  if (medRatio < 0.84 && growers < 0.17) pickCount = 0; // dead week
  else if (medRatio < 0.97) pickCount = 2; // quiet week
  else if (medRatio > 1.15 && growers > 0.6) pickCount = 10; // viral week
  else pickCount = 5; // normal week

  const ranked: string[] = [];
  if (pickCount > 0) {
    const scored: Array<[number, string]> = [];
    for (const g of games) {
      if (g.visits >= 25000) continue;
      scored.push([outlook(g), g.id]);
    }
    scored.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
    for (const [, id] of scored.slice(0, pickCount)) ranked.push(id);
  }

  mkdirSync(outDir, { recursive: true });
  const outFile = inFile.replace(/\.in$/, ".out");
  writeFileSync(join(outDir, outFile), JSON.stringify({ ranked }) + "\n");
}

main();
