"use client";

import { useEffect, useMemo, useState } from "react";
import { baskets } from "@/baskets";
import type { BasketSnapshot } from "@/app/api/categories/route";
import { BasketCard } from "@/components/BasketCard";
import { useWatchlist } from "@/lib/useWatchlist";

type SortMode = "movers" | "az" | "mcap";

const SORT_LABELS: Record<SortMode, string> = {
  movers: "Biggest movers",
  az: "A–Z",
  mcap: "Market cap",
};

interface HistoryRow {
  t: number;
  changes: Record<string, number | null>;
}

export function Feed() {
  const [snapshots, setSnapshots] = useState<Record<string, BasketSnapshot>>({});
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>("movers");
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const { toggle, isSaved, hydrated, ids } = useWatchlist();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/categories");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Record<string, BasketSnapshot>;
        if (!cancelled) {
          setSnapshots(data);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Couldn't reach CoinGecko. Showing last known data if any.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    async function loadHistory() {
      try {
        const res = await fetch("/api/history");
        if (!res.ok) return;
        const data = (await res.json()) as { rows: HistoryRow[] };
        if (!cancelled) setHistoryRows(data.rows);
      } catch {
        // sparklines are a nice-to-have; ignore failures
      }
    }
    load();
    loadHistory();
    const t = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  const historyByBasket = useMemo(() => {
    const out: Record<string, number[]> = {};
    for (const row of historyRows) {
      for (const [id, v] of Object.entries(row.changes)) {
        if (v == null) continue;
        (out[id] ??= []).push(v);
      }
    }
    return out;
  }, [historyRows]);

  const rows = useMemo(() => {
    let list = baskets.map((b) => ({ basket: b, snapshot: snapshots[b.id] }));
    if (watchlistOnly) list = list.filter((r) => ids.has(r.basket.id));
    switch (sort) {
      case "az":
        list = [...list].sort((a, b) => a.basket.name.localeCompare(b.basket.name));
        break;
      case "mcap":
        list = [...list].sort((a, b) => (b.snapshot?.marketCap ?? 0) - (a.snapshot?.marketCap ?? 0));
        break;
      case "movers":
      default:
        list = [...list].sort((a, b) => Math.abs(b.snapshot?.change24h ?? 0) - Math.abs(a.snapshot?.change24h ?? 0));
        break;
    }
    return list;
  }, [snapshots, sort, watchlistOnly, ids]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1 rounded-full bg-surface-2 p-1 text-sm">
          {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSort(mode)}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                sort === mode ? "bg-surface text-fg shadow-sm font-medium" : "text-muted"
              }`}
            >
              {SORT_LABELS[mode]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setWatchlistOnly((v) => !v)}
          className={`rounded-full px-3 py-1.5 text-sm transition-colors border ${
            watchlistOnly ? "bg-accent/15 border-accent text-accent font-medium" : "border-line text-muted"
          }`}
        >
          {watchlistOnly ? "⭐ My Watchlist" : "☆ My Watchlist"}
        </button>
      </div>

      {error && <p className="text-sm text-warn">{error}</p>}
      {hydrated && watchlistOnly && rows.length === 0 && (
        <p className="text-sm text-muted py-8 text-center">
          No saved baskets yet. Tap the ☆ on any card to save it here.
        </p>
      )}
      {loading && Object.keys(snapshots).length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-40 rounded-3xl border border-line bg-surface-2 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ basket, snapshot }) => (
            <BasketCard
              key={basket.id}
              basket={basket}
              snapshot={snapshot}
              history={historyByBasket[basket.id] ?? []}
              saved={isSaved(basket.id)}
              onToggleSave={() => toggle(basket.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
