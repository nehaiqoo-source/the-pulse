import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { baskets } from "@/baskets";
import { fetchBasketSnapshot, fetchBasketTokens, type BasketToken } from "@/lib/basketSnapshot";
import { formatCompactUsd } from "@/lib/format";
import { toneEmoji, vibeSentence } from "@/lib/vibe";
import { Sparkline } from "@/components/Sparkline";
import { CallIt } from "@/components/CallIt";
import { SiteHeader } from "@/components/SiteHeader";

export const revalidate = 60;

function formatPrice(n: number | null): string {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n < 1 ? 4 : 2,
    maximumFractionDigits: n < 1 ? 6 : 2,
  }).format(n);
}

function getBasket(id: string) {
  return baskets.find((b) => b.id === id);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const basket = getBasket(id);
  if (!basket) return { title: "Basket not found · The Pulse" };

  const title = `${basket.emoji} ${basket.name} · The Pulse`;
  const description = basket.why;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

function ChangeBadge({ change }: { change: number | null }) {
  const isUp = (change ?? 0) >= 0;
  const label = change == null ? "—" : `${isUp ? "+" : ""}${change.toFixed(1)}%`;
  return (
    <span
      className={`num font-semibold rounded-full px-2.5 py-1 text-sm whitespace-nowrap ${
        change == null ? "bg-surface-2 text-muted" : isUp ? "bg-long/15 text-long" : "bg-short/15 text-short"
      }`}
    >
      {label} 24h
    </span>
  );
}

function TokenRow({ token }: { token: BasketToken }) {
  const isUp = (token.change24h ?? 0) >= 0;
  return (
    <div className="flex items-center gap-3 py-3 border-b border-line last:border-b-0">
      <Image
        src={token.image}
        alt=""
        width={32}
        height={32}
        className="rounded-full bg-surface-2 object-cover shrink-0"
        unoptimized
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium truncate">{token.name}</p>
        <p className="text-xs text-muted uppercase">{token.symbol}</p>
      </div>
      <Sparkline values={token.sparkline} width={64} height={24} />
      <div className="text-right min-w-[88px]">
        <p className="num font-medium">{formatPrice(token.price)}</p>
        <p className="num text-xs text-muted">{formatCompactUsd(token.marketCap)} mcap</p>
      </div>
      <span
        className={`num text-sm font-semibold w-16 text-right ${
          token.change24h == null ? "text-muted" : isUp ? "text-long" : "text-short"
        }`}
      >
        {token.change24h == null ? "—" : `${isUp ? "+" : ""}${token.change24h.toFixed(1)}%`}
      </span>
    </div>
  );
}

export default async function BasketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const basket = getBasket(id);
  if (!basket) notFound();

  const [snapshot, tokens] = await Promise.all([fetchBasketSnapshot(id), fetchBasketTokens(id)]);

  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6">
        <SiteHeader active="feed" />

        <header className="rounded-3xl border border-line bg-surface p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-4xl leading-none shrink-0" aria-hidden>
                {basket.emoji}
              </span>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-semibold truncate">{basket.name}</h1>
                <p className="text-sm text-muted">{basket.why}</p>
              </div>
            </div>
            <ChangeBadge change={snapshot?.change24h ?? null} />
          </div>

          {snapshot == null ? (
            <p className="text-sm text-warn">Couldn&apos;t reach CoinGecko for this basket&apos;s snapshot.</p>
          ) : (
            <>
              <p className="text-base leading-snug">
                {toneEmoji(snapshot.change24h ?? 0)} {vibeSentence(basket.name, snapshot.change24h, null)}
              </p>
              <div className="flex items-center justify-between gap-3 flex-wrap text-sm">
                <div className="flex items-center -space-x-2">
                  {snapshot.top3.map((src, i) => (
                    <Image
                      key={src + i}
                      src={src}
                      alt=""
                      width={32}
                      height={32}
                      className="rounded-full border-2 border-surface bg-surface-2 object-cover"
                      unoptimized
                    />
                  ))}
                </div>
                <span className="num text-muted">{formatCompactUsd(snapshot.marketCap)} total market cap</span>
              </div>
            </>
          )}
        </header>

        <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-2">Tokens in this basket</h2>
          {tokens == null ? (
            <p className="text-sm text-warn py-6">Couldn&apos;t load tokens for this basket right now.</p>
          ) : tokens.length === 0 ? (
            <p className="text-sm text-muted py-6">No tokens found for this category.</p>
          ) : (
            <div className="flex flex-col">
              {tokens.map((t) => (
                <TokenRow key={t.id} token={t} />
              ))}
            </div>
          )}
        </section>

        <CallIt basketId={basket.id} basketName={basket.name} />
      </div>
    </main>
  );
}
