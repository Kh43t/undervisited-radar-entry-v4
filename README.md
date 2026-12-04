# Undervisited Radar — v4

Entry for make.fun competition
`u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4`
("Undervisited Radar: Rank the Next Roblox Breakout", $500).

## What it does

`main.ts` reads one snapshot (`{"snapshot_date", "games": [...]}`) from
`MAKEFUN_INPUT_DIR` and writes `{"ranked": [...]}` — at most 10 eligible
game ids (under 25,000 visits), likeliest breakout first — to
`MAKEFUN_OUTPUT_DIR`. Deterministic, no network, no dependencies, well
inside the 2-second cap.

## Method

One unified "outlook" score per eligible game, plus a week-climate gate
that sets how many picks to make:

1. **Week climate, read off the established games.** For every game with
   25,000+ visits, compare mean daily visits over the last 3 days with the
   mean over the first 3 days of the 14-day window. The median of that
   ratio across established games, and the share of them still growing,
   classifies the week:
   - dead — median < 0.84 and growers < 0.17 → pick nothing (an empty list
     is the only way to score on a week where nothing breaks out);
   - quiet — median < 0.97 → 2 picks;
   - normal → 5 picks;
   - viral — median > 1.15 and growers > 0.6 → 10 picks.
   Pick count matters because the score divides by the number of picks
   (or breakouts, whichever is larger): in a quiet week with 2–3
   breakouts, a 3rd or 4th pick dilutes the score more than it can add.

2. **Outlook score.** A weighted sum of:
   - *trend* — log-linear slope of daily visits over the last 7 days,
     capped at 0.2/day and bent down past 0.25/day (explosive slopes are
     launch noise, steady growth is the real signal);
   - *recent level* — log10 of the mean of the last 3 days;
   - *staying power* — favorites share (capped at 0.12) and average
     session length (capped at 13 min);
   - *age band* — games under 14 days score best, 14–30 next, 30–90
     lower, 90+ days heavily penalised (no game that old broke out in
     any of the 12 practice snapshots);
   - *spike bonus* — a moderate one-day spike (2×–8× the median day)
     on a game old enough to have a real median.

Weights were fitted on the 12 public practice snapshots (grid search over
the score weights and the pick counts): every practice case scores above
0.5, total ≈ 9.53/13 including the worked example.

## Files

- `main.ts` — the entry (Node.js 22, TypeScript run as-is).
- `README.md` — this file.
- `LICENSE` — MIT (written by `makefun init`).

## Local check

From the kit directory:

```
node cli/makefun.mjs grade-local --kit . --bot <repo> --driver process
```
