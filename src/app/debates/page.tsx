"use client";

// "Basket Debates": two of The Pulse's curated baskets face off head-to-head on 24h %
// change. Open debate(s) at the top (usually just one, since the backend keeps a
// single one open at a time), recently resolved debates below with full arguments and
// a per-wallet win-rate leaderboard at the bottom.
import { useEffect, useMemo, useState } from "react";
import { DebateCard, ResolvedDebateCard } from "@/components/DebateCard";
import { SiteHeader } from "@/components/SiteHeader";
import type { Debate } from "@/lib/debates";

function shortWallet(w: string): string {
  return `${w.slice(0, 4)}…${w.slice(-4)}`;
}

// Kept as a standalone helper (not inlined in the component body) so the component's
// render stays free of direct impure-function calls like Date.now().
function isOpen(d: Debate): boolean {
  return !d.resolved && d.resolvesAt > Date.now();
}

interface LeaderRow {
  wallet: string;
  wins: number;
  losses: number;
  total: number;
  winRate: number;
}

function buildLeaderboard(debates: Debate[]): LeaderRow[] {
  const byWallet = new Map<string, { wins: number; losses: number }>();
  for (const d of debates) {
    if (!d.resolved || d.outcome == null || d.outcome === "tie" || d.outcome === "void") continue;
    for (const p of d.positions) {
      const entry = byWallet.get(p.wallet) ?? { wins: 0, losses: 0 };
      if (p.side === d.outcome) entry.wins += 1;
      else entry.losses += 1;
      byWallet.set(p.wallet, entry);
    }
  }
  const rows: LeaderRow[] = Array.from(byWallet.entries())
    .map(([wallet, { wins, losses }]) => ({
      wallet,
      wins,
      losses,
      total: wins + losses,
      winRate: wins + losses > 0 ? wins / (wins + losses) : 0,
    }))
    .filter((r) => r.total >= 1);
  rows.sort((a, b) => b.winRate - a.winRate || b.total - a.total);
  return rows;
}

export default function DebatesPage() {
  const [debates, setDebates] = useState<Debate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/debate", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { debates: Debate[] };
        if (!cancelled) setDebates(data.debates);
      } catch {
        if (!cancelled) setError("Couldn't load debates right now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const openDebates = useMemo(
    () => debates.filter(isOpen).sort((a, b) => b.createdAt - a.createdAt),
    [debates]
  );
  const resolvedDebates = useMemo(
    () =>
      [...debates]
        .filter((d) => d.resolved)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 10),
    [debates]
  );
  const leaderboard = useMemo(() => buildLeaderboard(debates), [debates]);

  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <SiteHeader active="debates" />
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Basket Debates <span aria-hidden>⚔️</span>
          </h1>
          <p className="text-muted text-sm sm:text-base max-w-xl">
            Two baskets, one 24h clock. Pick a side, make your case, prove it with a devnet memo. The higher 24h %
            change wins.
          </p>
        </header>

        {error && <p className="text-sm text-warn">{error}</p>}

        {loading ? (
          <p className="text-sm text-muted py-6">Loading…</p>
        ) : openDebates.length === 0 ? (
          <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <p className="text-sm text-muted py-6 text-center">
              No open debate right now - check back shortly, a new one gets opened automatically.
            </p>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {openDebates.map((d) => (
              <DebateCard key={d.id} debate={d} />
            ))}
          </div>
        )}

        <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 max-w-3xl w-full">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-3">Recently resolved</h2>
          {resolvedDebates.length === 0 ? (
            <p className="text-sm text-muted py-4">Nothing resolved yet.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {resolvedDebates.map((d) => (
                <ResolvedDebateCard key={d.id} debate={d} />
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 max-w-3xl w-full">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-2">Debate Leaderboard</h2>
          <p className="text-xs text-muted mb-3">
            Win-rate across every resolved debate a wallet took a side in. Needs at least one resolved debate to show
            up.
          </p>
          {leaderboard.length === 0 ? (
            <p className="text-sm text-muted py-4">No resolved debates yet.</p>
          ) : (
            <div className="flex flex-col">
              {leaderboard.map((row, i) => (
                <div key={row.wallet} className="flex items-center gap-3 py-3 border-b border-line last:border-b-0">
                  <span className="num text-sm text-muted w-6 text-right shrink-0">{i + 1}</span>
                  <span className="font-mono text-sm flex-1 truncate">{shortWallet(row.wallet)}</span>
                  <span className="num text-sm text-muted">
                    {row.wins}/{row.total}
                  </span>
                  <span className="num font-semibold text-sm w-14 text-right">{Math.round(row.winRate * 100)}%</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
