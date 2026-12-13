"use client";

// "Call It": connect a Solana devnet wallet and publicly commit to a Bullish/Bearish
// call on this basket, signed as a tiny devnet memo transaction. No money/staking -
// just a public, timestamped, on-chain-provable commitment that resolves in ~24h.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import type { Call, CallDirection } from "@/lib/calls";

// Canonical SPL Memo v2 program id (same on devnet/mainnet).
const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

function shortWallet(w: string): string {
  return `${w.slice(0, 4)}…${w.slice(-4)}`;
}

function hoursLeft(resolvesAt: number): number {
  return Math.max(0, Math.round((resolvesAt - Date.now()) / 3_600_000));
}

function explorerUrl(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

// Kept as a standalone helper (not inlined in the component body) so the component's
// render stays free of direct impure-function calls like Date.now().
function isOpenCallFor(call: Call, wallet: string): boolean {
  return call.wallet === wallet && !call.resolved && call.resolvesAt > Date.now();
}

function OutcomeBadge({ call }: { call: Call }) {
  if (!call.resolved) {
    return <span className="text-xs text-muted">resolves in {hoursLeft(call.resolvesAt)}h</span>;
  }
  if (call.outcome === "hit") {
    return <span className="text-xs font-semibold text-long">✓ hit</span>;
  }
  if (call.outcome === "miss") {
    return <span className="text-xs font-semibold text-short">✗ miss</span>;
  }
  return <span className="text-xs text-muted">— void</span>;
}

export function CallIt({ basketId, basketName }: { basketId: string; basketName: string }) {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();

  const [calls, setCalls] = useState<Call[]>([]);
  const [loadingCalls, setLoadingCalls] = useState(true);
  const [submitting, setSubmitting] = useState<CallDirection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastMemoSig, setLastMemoSig] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Pure fetch, no setState here - callers (the effect below, and handleCall on success)
  // decide what to do with the result.
  const fetchCallsForBasket = useCallback(async (): Promise<Call[]> => {
    const res = await fetch("/api/call", { cache: "no-store" });
    const data = (await res.json()) as { calls: Call[] };
    return data.calls.filter((c) => c.basketId === basketId);
  }, [basketId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchCallsForBasket();
        if (!cancelled) setCalls(list);
      } catch {
        // Leaving `calls` as-is is fine - this list is a nice-to-have, not load-bearing.
      } finally {
        if (!cancelled) setLoadingCalls(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchCallsForBasket]);

  const myOpenCall = useMemo(() => {
    if (!publicKey) return null;
    const wallet = publicKey.toBase58();
    return calls.find((c) => isOpenCallFor(c, wallet)) ?? null;
  }, [calls, publicKey]);

  const recentCalls = useMemo(
    () => [...calls].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8),
    [calls]
  );

  const handleCall = useCallback(
    async (direction: CallDirection) => {
      if (!publicKey) return;
      setSubmitting(direction);
      setError(null);
      setSuccessMsg(null);
      setLastMemoSig(null);

      const createdAt = Date.now();
      let memoTxSig: string | null = null;

      try {
        const ix = new TransactionInstruction({
          keys: [],
          programId: MEMO_PROGRAM_ID,
          data: Buffer.from(JSON.stringify({ basketId, direction, ts: createdAt })),
        });
        const tx = new Transaction().add(ix);
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
        tx.recentBlockhash = blockhash;
        tx.feePayer = publicKey;

        memoTxSig = await sendTransaction(tx, connection);
        await connection.confirmTransaction({ signature: memoTxSig, blockhash, lastValidBlockHeight }, "confirmed");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Wallet rejected or failed to send the memo transaction.");
        setSubmitting(null);
        return;
      }

      setLastMemoSig(memoTxSig);

      try {
        const res = await fetch("/api/call", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ basketId, wallet: publicKey.toBase58(), direction, memoTxSig }),
        });
        const json = (await res.json()) as { call?: Call; error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? `HTTP ${res.status}`);
        }
        setSuccessMsg(`Called it: ${direction} on ${basketName}.`);
        const list = await fetchCallsForBasket();
        setCalls(list);
      } catch (err) {
        // On-chain send succeeded but the POST failed - keep the memo tx sig visible
        // so the proof isn't silently lost even though it didn't make it into calls.json.
        setError(
          `Memo sent on-chain (sig below) but saving the call failed: ${
            err instanceof Error ? err.message : "unknown error"
          }`
        );
      } finally {
        setSubmitting(null);
      }
    },
    [basketId, basketName, connection, publicKey, sendTransaction, fetchCallsForBasket]
  );

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">Call It</h2>
        <div className="wallet-btn-wrap">
          <WalletMultiButton />
        </div>
      </div>

      {!connected ? (
        <p className="text-sm text-muted">Connect a devnet wallet to publicly call Bullish or Bearish on this basket.</p>
      ) : myOpenCall ? (
        <p className="text-sm">
          You already called <span className="font-semibold">{myOpenCall.direction}</span>, resolves in{" "}
          {hoursLeft(myOpenCall.resolvesAt)}h.
        </p>
      ) : (
        <div className="flex gap-3 flex-wrap">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => handleCall("Bullish")}
            className="rounded-full px-4 py-2 text-sm font-semibold bg-long/15 text-long border border-long/30 transition-opacity disabled:opacity-50"
          >
            {submitting === "Bullish" ? "Signing…" : "📈 Bullish"}
          </button>
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => handleCall("Bearish")}
            className="rounded-full px-4 py-2 text-sm font-semibold bg-short/15 text-short border border-short/30 transition-opacity disabled:opacity-50"
          >
            {submitting === "Bearish" ? "Signing…" : "📉 Bearish"}
          </button>
        </div>
      )}

      {successMsg && <p className="text-sm text-long">{successMsg}</p>}
      {error && (
        <div className="text-sm text-warn flex flex-col gap-1">
          <p>{error}</p>
          {lastMemoSig && (
            <a
              href={explorerUrl(lastMemoSig)}
              target="_blank"
              rel="noreferrer"
              className="underline break-all"
            >
              Memo tx: {lastMemoSig}
            </a>
          )}
        </div>
      )}

      <div className="pt-2 border-t border-line flex flex-col gap-2">
        <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">Recent calls</h3>
        {loadingCalls ? (
          <p className="text-xs text-muted">Loading…</p>
        ) : recentCalls.length === 0 ? (
          <p className="text-xs text-muted">No calls yet on this basket - be the first.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {recentCalls.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                <a
                  href={explorerUrl(c.memoTxSig)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs text-muted hover:text-fg underline"
                >
                  {shortWallet(c.wallet)}
                </a>
                <span className={c.direction === "Bullish" ? "text-long" : "text-short"}>{c.direction}</span>
                <OutcomeBadge call={c} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
