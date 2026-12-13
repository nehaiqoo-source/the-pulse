// Per-basket token list: the actual coins inside a CoinGecko category, with
// price, 24h change, market cap and a 7-day sparkline for each. Powers the
// basket detail page (src/app/basket/[id]/page.tsx).
import { NextResponse } from "next/server";
import { baskets } from "@/baskets";
import { fetchBasketTokens } from "@/lib/basketSnapshot";

export const revalidate = 60;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const basket = baskets.find((b) => b.id === id);
  if (!basket) return NextResponse.json({ error: "unknown basket" }, { status: 404 });

  const tokens = await fetchBasketTokens(id);
  if (tokens == null) return NextResponse.json({ error: "coingecko fetch failed" }, { status: 502 });

  return NextResponse.json({ basketId: id, tokens });
}
