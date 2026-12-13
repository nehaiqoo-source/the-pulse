// Resolves pending "Call It" predictions in data/calls.json against real CoinGecko
// data. For every call whose resolvesAt has passed and that isn't resolved yet, fetches
// the basket's current 24h category change via fetchBasketSnapshot and decides hit/miss/void.
//
// This script ONLY ever writes resolved/outcome/actualChangePct on existing calls - it
// never creates new calls (that's the frontend /api/call route's job) and never touches
// wallet/direction/memoTxSig/createdAt/basketId/baselineChangePct.
//
// Modeled on scripts/history-logger.ts's style/conventions. Run manually or on a schedule:
//   npm run resolve-calls

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fetchBasketSnapshot } from "../src/lib/basketSnapshot.ts";
import type { Call, CallOutcome, CallsFile } from "../src/lib/calls.ts";

const DATA_DIR = path.join(import.meta.dirname, "..", "data");
const FILE = path.join(DATA_DIR, "calls.json");

async function loadCalls(): Promise<CallsFile> {
  try {
    const raw = JSON.parse(await readFile(FILE, "utf8"));
    if (raw && Array.isArray(raw.calls)) return raw as CallsFile;
    return { calls: [] };
  } catch {
    return { calls: [] };
  }
}

function resolveOutcome(direction: Call["direction"], actual: number | null): { outcome: CallOutcome; actualChangePct: number | null } {
  if (actual == null) return { outcome: "void", actualChangePct: null };
  if (direction === "Bullish") return { outcome: actual > 0 ? "hit" : "miss", actualChangePct: actual };
  return { outcome: actual < 0 ? "hit" : "miss", actualChangePct: actual };
}

async function main() {
  if (!process.env.COINGECKO_API_KEY) {
    throw new Error("COINGECKO_API_KEY not set (check .env.local)");
  }

  const data = await loadCalls();
  const now = Date.now();
  const due = data.calls.filter((c) => !c.resolved && c.resolvesAt <= now);

  if (due.length === 0) {
    console.log("No due calls to resolve.");
    return;
  }

  let resolvedCount = 0;

  for (const call of due) {
    try {
      const snapshot = await fetchBasketSnapshot(call.basketId);
      const actual = snapshot?.change24h ?? null;
      const { outcome, actualChangePct } = resolveOutcome(call.direction, actual);

      call.resolved = true;
      call.outcome = outcome;
      call.actualChangePct = actualChangePct;
      resolvedCount++;

      console.log(`Resolved ${call.id}: ${call.direction} on ${call.basketId} -> ${outcome} (actual ${actualChangePct}%)`);
    } catch (err) {
      console.warn(`Skipping call ${call.id} (basketId=${call.basketId}): ${err instanceof Error ? err.message : err}`);
    }
  }

  await writeFile(FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log(`Resolved ${resolvedCount}/${due.length} due calls.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
