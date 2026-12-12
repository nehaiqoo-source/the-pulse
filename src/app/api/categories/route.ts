// CoinGecko category snapshot for the baskets we track, enriched with the single
// biggest-moving top-3 coin per basket so the vibe sentence can name a name.
// Runs on the server so the API key stays private.
// Adapted from the-pit's app/src/app/api/categories/route.ts (top_3_coins image filtering).
import { NextResponse } from "next/server";
import { baskets } from "@/baskets";

export const revalidate = 60;

interface Category {
  id: string;
  market_cap: number | null;
  market_cap_change_24h: number | null;
  volume_24h: number | null;
  top_3_coins: string[];
  top_3_coins_id: string[];
  updated_at: string | null;
}

interface Coin {
  id: string;
  symbol: string;
  name: string;
  price_change_percentage_24h: number | null;
}

export interface Mover {
  id: string;
  symbol: string;
  name: string;
  change24h: number;
}

export interface BasketSnapshot {
  marketCap: number | null;
  change24h: number | null;
  volume24h: number | null;
  top3: string[];
  updatedAt: string | null;
  /** The top-3 coin with the largest absolute 24h move, if we could tell. */
  biggestMover: Mover | null;
}

const COINGECKO_BASE = "https://pro-api.coingecko.com/api/v3";

export async function GET() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return NextResponse.json({ error: "missing api key" }, { status: 500 });
  const headers = { "x-cg-pro-api-key": key, accept: "application/json" };

  const catRes = await fetch(`${COINGECKO_BASE}/coins/categories`, {
    headers,
    next: { revalidate: 60 },
  });
  if (!catRes.ok) return NextResponse.json({ error: `coingecko ${catRes.status}` }, { status: 502 });

  const rows = (await catRes.json()) as Category[];
  const wanted = new Set(baskets.map((m) => m.id));
  const wantedRows = rows.filter((r) => wanted.has(r.id));

  // One extra call to get per-coin 24h change for every top-3 coin across all baskets,
  // so we can name the biggest mover in each basket's vibe sentence.
  const coinIds = Array.from(new Set(wantedRows.flatMap((r) => r.top_3_coins_id ?? [])));
  const coinChanges = new Map<string, Coin>();
  if (coinIds.length > 0) {
    const coinsRes = await fetch(
      `${COINGECKO_BASE}/coins/markets?vs_currency=usd&ids=${coinIds.join(",")}&price_change_percentage=24h`,
      { headers, next: { revalidate: 60 } },
    );
    if (coinsRes.ok) {
      const coins = (await coinsRes.json()) as Coin[];
      for (const c of coins) coinChanges.set(c.id, c);
    }
  }

  const out: Record<string, BasketSnapshot> = Object.fromEntries(
    wantedRows.map((r) => {
      const ids = r.top_3_coins_id ?? [];
      let biggestMover: Mover | null = null;
      for (const id of ids) {
        const c = coinChanges.get(id);
        if (c?.price_change_percentage_24h == null) continue;
        if (!biggestMover || Math.abs(c.price_change_percentage_24h) > Math.abs(biggestMover.change24h)) {
          biggestMover = { id: c.id, symbol: c.symbol, name: c.name, change24h: c.price_change_percentage_24h };
        }
      }
      return [
        r.id,
        {
          marketCap: r.market_cap,
          change24h: r.market_cap_change_24h,
          volume24h: r.volume_24h,
          top3: (r.top_3_coins ?? []).filter((u) => /^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(u)).slice(0, 3),
          updatedAt: r.updated_at,
          biggestMover,
        } satisfies BasketSnapshot,
      ];
    }),
  );
  return NextResponse.json(out);
}
