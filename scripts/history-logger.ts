// Optional local stepping stone toward future sparklines. Appends one JSON row per
// run to data/history.json with each basket's 24h change, so a future version could
// chart a short trend line instead of just "up/down today".
//
// This is intentionally bare: no scheduler, no GitHub Action, no publishing - just the
// logging logic. Run it manually or wire it into cron/launchd yourself:
//   npm run log-history
//
// Modeled loosely on long-tail-perps/scripts/history.ts's append-and-trim approach,
// but much simpler (local file, no GitHub branch, no keeper process).

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { baskets } from "../src/baskets.ts";

const DATA_DIR = path.join(import.meta.dirname, "..", "data");
const FILE = path.join(DATA_DIR, "history.json");
const KEEP_MS = 7 * 24 * 3600 * 1000; // keep a week of rows locally

interface Row {
  t: number; // unix ms
  changes: Record<string, number | null>; // basket id -> 24h % change at that time
}

interface History {
  rows: Row[];
}

async function loadHistory(): Promise<History> {
  try {
    return JSON.parse(await readFile(FILE, "utf8"));
  } catch {
    return { rows: [] };
  }
}

async function fetchChanges(): Promise<Record<string, number | null>> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY not set (check .env.local)");

  const res = await fetch("https://pro-api.coingecko.com/api/v3/coins/categories", {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`coingecko ${res.status}`);

  const rows = (await res.json()) as { id: string; market_cap_change_24h: number | null }[];
  const wanted = new Set(baskets.map((b) => b.id));
  const out: Record<string, number | null> = {};
  for (const r of rows) if (wanted.has(r.id)) out[r.id] = r.market_cap_change_24h;
  return out;
}

async function main() {
  const [history, changes] = await Promise.all([loadHistory(), fetchChanges()]);
  const now = Date.now();
  history.rows.push({ t: now, changes });
  history.rows = history.rows.filter((r) => now - r.t <= KEEP_MS);

  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(FILE, JSON.stringify(history), "utf8");
  console.log(`Logged ${Object.keys(changes).length} baskets to ${FILE} (${history.rows.length} rows kept).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
