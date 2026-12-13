"use client";

import Image from "next/image";
import Link from "next/link";
import type { Basket } from "@/baskets";
import type { BasketSnapshot } from "@/app/api/categories/route";
import { toneEmoji, vibeSentence } from "@/lib/vibe";
import { formatCompactUsd } from "@/lib/format";
import { Sparkline } from "@/components/Sparkline";

interface Props {
  basket: Basket;
  snapshot: BasketSnapshot | undefined;
  history: number[];
  saved: boolean;
  onToggleSave: () => void;
}

export function BasketCard({ basket, snapshot, history, saved, onToggleSave }: Props) {
  const change = snapshot?.change24h ?? null;
  const isUp = (change ?? 0) >= 0;
  const changeLabel = change == null ? "—" : `${isUp ? "+" : ""}${change.toFixed(1)}%`;

  return (
    <Link
      href={`/basket/${basket.id}`}
      className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-sm flex flex-col gap-4 transition-colors hover:border-accent/40"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-3xl leading-none shrink-0" aria-hidden>
            {basket.emoji}
          </span>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold truncate">{basket.name}</h2>
            <p className="text-sm text-muted truncate">{basket.why}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleSave();
          }}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${basket.name} from watchlist` : `Save ${basket.name} to watchlist`}
          className="shrink-0 text-2xl leading-none p-1 -m-1 rounded-full transition-transform active:scale-90"
        >
          {saved ? "⭐" : "☆"}
        </button>
      </div>

      <p className="text-base sm:text-lg leading-snug">
        {change == null ? "😐" : toneEmoji(change)} {vibeSentence(basket.name, change, snapshot?.biggestMover ?? null)}
      </p>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center -space-x-2">
          {(snapshot?.top3 ?? []).map((src, i) => (
            <Image
              key={src + i}
              src={src}
              alt=""
              width={28}
              height={28}
              className="rounded-full border-2 border-surface bg-surface-2 object-cover"
              unoptimized
            />
          ))}
        </div>

        <div className="flex items-center gap-2 text-sm">
          <Sparkline values={history} />
          <span
            className={`num font-semibold rounded-full px-2.5 py-1 whitespace-nowrap ${
              change == null ? "bg-surface-2 text-muted" : isUp ? "bg-long/15 text-long" : "bg-short/15 text-short"
            }`}
          >
            {changeLabel} 24h
          </span>
          <span className="num text-muted hidden sm:inline">{formatCompactUsd(snapshot?.marketCap ?? null)} mcap</span>
        </div>
      </div>
    </Link>
  );
}
