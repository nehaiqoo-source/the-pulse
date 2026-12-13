// Creates and resolves "Basket Debates" in data/debates.json against real CoinGecko
// data. Two curated baskets (src/baskets.ts) are put head-to-head; whichever basket's
// 24h market-cap % change (via fetchBasketSnapshot) is higher ~24h later wins that
// side. No money, no jury -- just a timed, data-resolved head-to-head.
//
// This script owns the full debate lifecycle on the backend side:
//   a. resolves any debate whose resolvesAt has passed and isn't resolved yet
//   b. tops up open debates (!resolved && resolvesAt > now) back up to
//      TARGET_OPEN_DEBATES, so 5-7 debates are live at once instead of just one
// Both run on every invocation, in that order, so debates that just resolved
// free up slots that get refilled with fresh pairs in the same run.
//
// This is a shared contract with a second, independently-built agent (the frontend's
// /api/debate route, /debates page, leaderboard) that owns positions/wallet/memoTxSig --
// this script never touches `positions` on any debate, only the debate-level
// create/resolve fields.
//
// Modeled closely on scripts/call-resolver.ts's conventions. Run manually or on a
// schedule:
//   npm run run-debates

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { baskets } from "../src/baskets.ts";
import { fetchBasketSnapshot } from "../src/lib/basketSnapshot.ts";
import type { Debate, DebateOutcome, DebatesFile } from "../src/lib/debates.ts";

const DATA_DIR = path.join(import.meta.dirname, "..", "data");
const FILE = path.join(DATA_DIR, "debates.json");
const DEBATE_WINDOW_MS = 24 * 3600 * 1000;
const RECENT_PAIRS_TO_AVOID = 3; // try to avoid repeating the same pair as the last N debates
const TARGET_OPEN_DEBATES = 6; // keep 5-7 debates open at once (top up to this count each run)

async function loadDebates(): Promise<DebatesFile> {
  try {
    const raw = JSON.parse(await readFile(FILE, "utf8"));
    if (raw && Array.isArray(raw.debates)) return raw as DebatesFile;
    return { debates: [] };
  } catch {
    return { debates: [] };
  }
}

async function saveDebates(data: DebatesFile): Promise<void> {
  await writeFile(FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("::");
}

function openPairs(data: DebatesFile, now: number): Set<string> {
  return new Set(
    data.debates.filter((d) => !d.resolved && d.resolvesAt > now).map((d) => pairKey(d.basketA, d.basketB))
  );
}

function pickBasketPair(data: DebatesFile, now: number, avoidAlsoThisRun: Set<string>): [string, string] {
  const recentPairs = new Set(
    data.debates
      .slice()
      .sort((x, y) => y.createdAt - x.createdAt)
      .slice(0, RECENT_PAIRS_TO_AVOID)
      .map((d) => pairKey(d.basketA, d.basketB))
  );
  const currentlyOpen = openPairs(data, now);

  const ids = baskets.map((b) => b.id);
  const isTaken = (a: string, b: string) => {
    const key = pairKey(a, b);
    return recentPairs.has(key) || currentlyOpen.has(key) || avoidAlsoThisRun.has(key);
  };

  // Try a handful of random draws to dodge recently-used/currently-open pairs;
  // simple randomness is fine for a hackathon, this is just a nicety.
  for (let attempt = 0; attempt < 50; attempt++) {
    const i = Math.floor(Math.random() * ids.length);
    let j = Math.floor(Math.random() * ids.length);
    while (j === i) j = Math.floor(Math.random() * ids.length);
    const [a, b] = [ids[i], ids[j]];
    if (!isTaken(a, b)) return [a, b];
  }

  // Fallback: just pick any two different baskets not already open right now
  // (there are 13 baskets -> 78 possible pairs, so this should rarely matter).
  for (let attempt = 0; attempt < 200; attempt++) {
    const i = Math.floor(Math.random() * ids.length);
    let j = Math.floor(Math.random() * ids.length);
    while (j === i) j = Math.floor(Math.random() * ids.length);
    const [a, b] = [ids[i], ids[j]];
    if (!currentlyOpen.has(pairKey(a, b)) && !avoidAlsoThisRun.has(pairKey(a, b))) return [a, b];
  }

  const i = Math.floor(Math.random() * ids.length);
  let j = Math.floor(Math.random() * ids.length);
  while (j === i) j = Math.floor(Math.random() * ids.length);
  return [ids[i], ids[j]];
}

function countOpenDebates(data: DebatesFile, now: number): number {
  return data.debates.filter((d) => !d.resolved && d.resolvesAt > now).length;
}

async function topUpDebates(data: DebatesFile, now: number): Promise<void> {
  const need = TARGET_OPEN_DEBATES - countOpenDebates(data, now);
  if (need <= 0) {
    console.log(`Already have ${countOpenDebates(data, now)} open debate(s), no top-up needed.`);
    return;
  }

  const pairsPickedThisRun = new Set<string>();
  for (let n = 0; n < need; n++) {
    const [basketA, basketB] = pickBasketPair(data, now, pairsPickedThisRun);
    pairsPickedThisRun.add(pairKey(basketA, basketB));

    const [snapA, snapB] = await Promise.all([
      fetchBasketSnapshot(basketA).catch(() => null),
      fetchBasketSnapshot(basketB).catch(() => null),
    ]);

    const createdAt = now + n; // nudge apart so ids never collide within one run
    const debate: Debate = {
      id: `${basketA}-vs-${basketB}-${createdAt}`,
      basketA,
      basketB,
      createdAt,
      resolvesAt: createdAt + DEBATE_WINDOW_MS,
      resolved: false,
      outcome: null,
      baselineChangeA: snapA?.change24h ?? null,
      baselineChangeB: snapB?.change24h ?? null,
      actualChangeA: null,
      actualChangeB: null,
      positions: [],
    };

    data.debates.push(debate);
    console.log(
      `Created debate ${debate.id}: ${basketA} (baseline ${debate.baselineChangeA}%) vs ${basketB} (baseline ${debate.baselineChangeB}%)`
    );
  }
}

function resolveOutcome(a: number | null | undefined, b: number | null | undefined): {
  outcome: DebateOutcome;
  actualChangeA: number | null;
  actualChangeB: number | null;
} {
  const actualChangeA = a ?? null;
  const actualChangeB = b ?? null;
  if (actualChangeA == null || actualChangeB == null) {
    return { outcome: "void", actualChangeA, actualChangeB };
  }
  if (actualChangeA === actualChangeB) {
    return { outcome: "tie", actualChangeA, actualChangeB };
  }
  return { outcome: actualChangeA > actualChangeB ? "A" : "B", actualChangeA, actualChangeB };
}

async function resolveDueDebates(data: DebatesFile, now: number): Promise<void> {
  const due = data.debates.filter((d) => !d.resolved && d.resolvesAt <= now);
  if (due.length === 0) {
    console.log("No due debates to resolve.");
    return;
  }

  let resolvedCount = 0;
  for (const debate of due) {
    try {
      const [snapA, snapB] = await Promise.all([
        fetchBasketSnapshot(debate.basketA).catch(() => null),
        fetchBasketSnapshot(debate.basketB).catch(() => null),
      ]);
      const { outcome, actualChangeA, actualChangeB } = resolveOutcome(
        snapA?.change24h,
        snapB?.change24h
      );

      debate.resolved = true;
      debate.outcome = outcome;
      debate.actualChangeA = actualChangeA;
      debate.actualChangeB = actualChangeB;
      resolvedCount++;

      console.log(
        `Resolved ${debate.id}: ${debate.basketA} (${actualChangeA}%) vs ${debate.basketB} (${actualChangeB}%) -> ${outcome}`
      );
    } catch (err) {
      console.warn(
        `Skipping debate ${debate.id} (basketA=${debate.basketA}, basketB=${debate.basketB}): ${
          err instanceof Error ? err.message : err
        }`
      );
    }
  }

  console.log(`Resolved ${resolvedCount}/${due.length} due debates.`);
}

async function main() {
  if (!process.env.COINGECKO_API_KEY) {
    throw new Error("COINGECKO_API_KEY not set (check .env.local)");
  }

  const data = await loadDebates();
  const now = Date.now();

  // Resolve first, then top up -- so debates that just came due free up slots
  // that get refilled with fresh ones in the same run.
  await resolveDueDebates(data, now);
  await topUpDebates(data, now);

  await saveDebates(data);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
