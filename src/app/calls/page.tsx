"use client";

// Lightweight leaderboard for the "Call It" feature: per-wallet hit-rate across all
// resolved calls, sorted best-first. A wallet needs at least one resolved call to appear.
import { useEffect, useState } from "react";
import { baskets } from "@/baskets";
import { SiteHeader } from "@/components/SiteHeader";
import type { Call } from "@/lib/calls";

function shortWallet(w: string): string {
  return `${w.slice(0, 4)}…${w.slice(-4)}`;
}

function explorerUrl(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

function basketLabel(id: string): string {
  const basket = baskets.find((b) => b.id === id);
  return basket ? `${basket.emoji} ${basket.name}` : id;
}

interface LeaderRow {
  wallet: string;
  hits: number;
  misses: number;
  total: number;
  winRate: number;
}

function buildLeaderboard(calls: Call[]): LeaderRow[] {
  const byWallet = new Map<string, { hits: number; misses: number }>();
  for (const c of calls) {
    if (!c.resolved || c.outcome == null || c.outcome === "void") continue;
    const entry = byWallet.get(c.wallet) ?? { hits: 0, misses: 0 };
    if (c.outcome === "hit") entry.hits += 1;
    else entry.misses += 1;
    byWallet.set(c.wallet, entry);
  }
  const rows: LeaderRow[] = Array.from(byWallet.entries())
    .map(([wallet, { hits, misses }]) => ({
      wallet,
      hits,
      misses,
      total: hits + misses,
      winRate: hits + misses > 0 ? hits / (hits + misses) : 0,
    }))
    .filter((r) => r.total >= 1);
  rows.sort((a, b) => b.winRate - a.winRate || b.total - a.total);
  return rows;
}

export default function CallsPage() {
  const [calls, setCalls] = useState<Call[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/call", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { calls: Call[] };
        if (!cancelled) setCalls(data.calls);
      } catch {
        if (!cancelled) setError("Couldn't load calls right now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const leaderboard = buildLeaderboard(calls);
  const resolved = [...calls]
    .filter((c) => c.resolved)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20);

  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <SiteHeader active="calls" />
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Call It Leaderboard <span aria-hidden>🎯</span>
          </h1>
          <p className="text-muted text-sm sm:text-base max-w-xl">
            Hit-rate across every resolved public call, signed on Solana devnet. Needs at least one resolved call to
            show up.
          </p>
        </header>

        {error && <p className="text-sm text-warn">{error}</p>}

        <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
          {loading ? (
            <p className="text-sm text-muted py-6">Loading…</p>
          ) : leaderboard.length === 0 ? (
            <p className="text-sm text-muted py-6">No resolved calls yet. Check back after the first round resolves.</p>
          ) : (
            <div className="flex flex-col">
              {leaderboard.map((row, i) => (
                <div
                  key={row.wallet}
                  className="flex items-center gap-3 py-3 border-b border-line last:border-b-0"
                >
                  <span className="num text-sm text-muted w-6 text-right shrink-0">{i + 1}</span>
                  <span className="font-mono text-sm flex-1 truncate">{shortWallet(row.wallet)}</span>
                  <span className="num text-sm text-muted">
                    {row.hits}/{row.total}
                  </span>
                  <span className="num font-semibold text-sm w-14 text-right">{Math.round(row.winRate * 100)}%</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-2">Recently resolved</h2>
          {resolved.length === 0 ? (
            <p className="text-sm text-muted py-4">Nothing resolved yet.</p>
          ) : (
            <div className="flex flex-col">
              {resolved.map((c) => (
                <div key={c.id} className="flex items-center gap-3 py-2.5 border-b border-line last:border-b-0 text-sm">
                  <span className="font-mono text-xs text-muted w-20 shrink-0 truncate">{shortWallet(c.wallet)}</span>
                  <span className="flex-1 truncate">{basketLabel(c.basketId)}</span>
                  <span className={c.direction === "Bullish" ? "text-long" : "text-short"}>{c.direction}</span>
                  <span
                    className={`text-xs font-semibold w-10 text-right ${
                      c.outcome === "hit" ? "text-long" : c.outcome === "miss" ? "text-short" : "text-muted"
                    }`}
                  >
                    {c.outcome === "hit" ? "✓ hit" : c.outcome === "miss" ? "✗ miss" : "— void"}
                  </span>
                  <a
                    href={explorerUrl(c.memoTxSig)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-muted hover:text-fg underline shrink-0"
                  >
                    proof
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
