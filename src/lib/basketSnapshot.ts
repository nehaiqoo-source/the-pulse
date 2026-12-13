// Shared server-side fetch for a single basket's category snapshot (market cap,
// 24h change, top3 avatars). Used by the basket detail page and its
// opengraph-image route, both of which need the same header data without
// pulling in the full client-side Feed/BasketCard machinery.
const COINGECKO_BASE = "https://pro-api.coingecko.com/api/v3";

interface Category {
  id: string;
  market_cap: number | null;
  market_cap_change_24h: number | null;
  top_3_coins: string[];
}

export interface BasketHeaderSnapshot {
  marketCap: number | null;
  change24h: number | null;
  top3: string[];
}

export async function fetchBasketSnapshot(id: string): Promise<BasketHeaderSnapshot | null> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return null;
  const headers = { "x-cg-pro-api-key": key, accept: "application/json" };

  const res = await fetch(`${COINGECKO_BASE}/coins/categories`, {
    headers,
    next: { revalidate: 60 },
  });
  if (!res.ok) return null;

  const rows = (await res.json()) as Category[];
  const row = rows.find((r) => r.id === id);
  if (!row) return null;

  return {
    marketCap: row.market_cap,
    change24h: row.market_cap_change_24h,
    top3: (row.top_3_coins ?? []).filter((u) => /^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(u)).slice(0, 3),
  };
}

interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  price_change_percentage_24h: number | null;
  sparkline_in_7d?: { price: number[] };
}

export interface BasketToken {
  id: string;
  symbol: string;
  name: string;
  image: string;
  price: number | null;
  change24h: number | null;
  marketCap: number | null;
  sparkline: number[];
}

/** The actual coins inside a category, each with price/change/mcap and a 7d sparkline. */
export async function fetchBasketTokens(id: string): Promise<BasketToken[] | null> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return null;
  const headers = { "x-cg-pro-api-key": key, accept: "application/json" };

  const url =
    `${COINGECKO_BASE}/coins/markets?vs_currency=usd&category=${encodeURIComponent(id)}` +
    `&order=market_cap_desc&per_page=50&sparkline=true&price_change_percentage=24h`;

  const res = await fetch(url, { headers, next: { revalidate: 60 } });
  if (!res.ok) return null;

  const rows = (await res.json()) as MarketCoin[];
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    name: r.name,
    image: r.image,
    price: r.current_price,
    change24h: r.price_change_percentage_24h,
    marketCap: r.market_cap,
    sparkline: r.sparkline_in_7d?.price ?? [],
  }));
}
