"use client";

// "Basket Debates": two curated baskets face off head-to-head on 24h % change.
// Connect a devnet wallet, pick a side (A or B), and leave a short public one-line
// argument, committed via the same devnet memo pattern as Call It. The memo itself only
// carries a compact {debateId, side, ts} payload - the argument text lives off-chain in
// data/debates.json via our own /api/debate route, appended after the memo confirms.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { baskets } from "@/baskets";
import type { Debate, DebatePosition, Side } from "@/lib/debates";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const MAX_ARGUMENT_LEN = 200;

function shortWallet(w: string): string {
  return `${w.slice(0, 4)}…${w.slice(-4)}`;
}

function explorerUrl(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

function basketInfo(id: string) {
  const b = baskets.find((x) => x.id === id);
  return b ?? { id, symbol: id, name: id, emoji: "❓", why: "" };
}

function fmtChange(n: number | null): string {
  if (n == null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

function timeLeft(resolvesAt: number): string {
  const ms = Math.max(0, resolvesAt - Date.now());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h <= 0 && m <= 0) return "resolving soon";
  if (h <= 0) return `${m}m left`;
  return `${h}h ${m}m left`;
}

function SideBadge({ side }: { side: Side }) {
  return (
    <span
      className={`text-xs font-semibold rounded-full px-2 py-0.5 whitespace-nowrap ${
        side === "A" ? "bg-long/15 text-long border border-long/30" : "bg-short/15 text-short border border-short/30"
      }`}
    >
      Side {side}
    </span>
  );
}

function ResultTag({ position, outcome }: { position: DebatePosition; outcome: Debate["outcome"] }) {
  if (outcome == null || outcome === "tie" || outcome === "void") return null;
  const won = position.side === outcome;
  return won ? (
    <span className="text-xs font-semibold text-long shrink-0">✓ won</span>
  ) : (
    <span className="text-xs font-semibold text-short shrink-0">✗ lost</span>
  );
}

function PositionRow({ position, outcome }: { position: DebatePosition; outcome?: Debate["outcome"] }) {
  const isA = position.side === "A";
  return (
    <li
      className={`flex flex-col gap-1 rounded-2xl border p-3 text-sm ${
        isA ? "border-long/20 bg-long/5" : "border-short/20 bg-short/5"
      }`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <SideBadge side={position.side} />
        <a
          href={explorerUrl(position.memoTxSig)}
          target="_blank"
          rel="noreferrer"
          className="font-mono text-xs text-muted hover:text-fg underline"
        >
          {shortWallet(position.wallet)}
        </a>
        {outcome !== undefined && <ResultTag position={position} outcome={outcome} />}
      </div>
      <p className="leading-snug break-words">{position.argument}</p>
    </li>
  );
}

export function DebateCard({ debate }: { debate: Debate }) {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();

  const [positions, setPositions] = useState<DebatePosition[]>(debate.positions);
  const [pickedSide, setPickedSide] = useState<Side | null>(null);
  const [argument, setArgument] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastMemoSig, setLastMemoSig] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [, forceTick] = useState(0);

  // Re-render periodically so the countdown stays live.
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const a = basketInfo(debate.basketA);
  const b = basketInfo(debate.basketB);

  const myPosition = useMemo(() => {
    if (!publicKey) return null;
    const wallet = publicKey.toBase58();
    return positions.find((p) => p.wallet === wallet) ?? null;
  }, [positions, publicKey]);

  const sortedPositions = useMemo(() => [...positions].sort((x, y) => x.placedAt - y.placedAt), [positions]);

  const refreshPositions = useCallback(async () => {
    try {
      const res = await fetch("/api/debate", { cache: "no-store" });
      const data = (await res.json()) as { debates: Debate[] };
      const fresh = data.debates.find((d) => d.id === debate.id);
      if (fresh) setPositions(fresh.positions);
    } catch {
      // Best-effort refresh; keep showing what we already have.
    }
  }, [debate.id]);

  const handleSubmit = useCallback(async () => {
    if (!publicKey || !pickedSide) return;
    const trimmedArgument = argument.trim().slice(0, MAX_ARGUMENT_LEN);
    if (!trimmedArgument) {
      setError("Write a short argument first.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    setLastMemoSig(null);

    const ts = Date.now();
    let memoTxSig: string | null = null;

    try {
      const ix = new TransactionInstruction({
        keys: [],
        programId: MEMO_PROGRAM_ID,
        data: Buffer.from(JSON.stringify({ debateId: debate.id, side: pickedSide, ts })),
      });
      const tx = new Transaction().add(ix);
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;

      memoTxSig = await sendTransaction(tx, connection);
      await connection.confirmTransaction({ signature: memoTxSig, blockhash, lastValidBlockHeight }, "confirmed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet rejected or failed to send the memo transaction.");
      setSubmitting(false);
      return;
    }

    setLastMemoSig(memoTxSig);

    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          debateId: debate.id,
          wallet: publicKey.toBase58(),
          side: pickedSide,
          argument: trimmedArgument,
          memoTxSig,
        }),
      });
      const json = (await res.json()) as { position?: DebatePosition; error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setSuccessMsg(`Position recorded on Side ${pickedSide}.`);
      setArgument("");
      setPickedSide(null);
      await refreshPositions();
    } catch (err) {
      // On-chain send succeeded but the POST failed - keep the memo tx sig visible
      // so the proof isn't silently lost even though it didn't make it into debates.json.
      setError(
        `Memo sent on-chain (sig below) but saving your position failed: ${
          err instanceof Error ? err.message : "unknown error"
        }`
      );
    } finally {
      setSubmitting(false);
    }
  }, [argument, connection, debate.id, pickedSide, publicKey, sendTransaction, refreshPositions]);

  const votesA = sortedPositions.filter((p) => p.side === "A").length;
  const votesB = sortedPositions.filter((p) => p.side === "B").length;

  return (
    <section className="debate-arena rounded-3xl border border-line p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">Basket Debate ⚔️</h2>
        <div className="wallet-btn-wrap">
          <WalletMultiButton />
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-3xl leading-none" aria-hidden>
            {a.emoji}
          </span>
          <p className="font-semibold text-sm">{a.name}</p>
          <span className={`num text-sm font-semibold ${(debate.baselineChangeA ?? 0) >= 0 ? "text-long" : "text-short"}`}>
            {fmtChange(debate.baselineChangeA)} baseline
          </span>
          <span className="text-xs text-muted">{votesA} votes</span>
        </div>
        <span className="text-muted text-sm font-semibold">vs</span>
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-3xl leading-none" aria-hidden>
            {b.emoji}
          </span>
          <p className="font-semibold text-sm">{b.name}</p>
          <span className={`num text-sm font-semibold ${(debate.baselineChangeB ?? 0) >= 0 ? "text-long" : "text-short"}`}>
            {fmtChange(debate.baselineChangeB)} baseline
          </span>
          <span className="text-xs text-muted">{votesB} votes</span>
        </div>
      </div>

      <p className="text-center text-xs text-muted">{timeLeft(debate.resolvesAt)}</p>

      {!connected ? (
        <p className="text-sm text-muted text-center">Connect a devnet wallet to pick a side and make your case.</p>
      ) : myPosition ? (
        <p className="text-sm text-center">
          You picked <span className="font-semibold">Side {myPosition.side}</span> ({basketInfo(myPosition.side === "A" ? debate.basketA : debate.basketB).name}).
        </p>
      ) : pickedSide ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            Make your case for <span className="font-semibold">Side {pickedSide}</span> (
            {basketInfo(pickedSide === "A" ? debate.basketA : debate.basketB).name}):
          </p>
          <textarea
            value={argument}
            onChange={(e) => setArgument(e.target.value.slice(0, MAX_ARGUMENT_LEN))}
            maxLength={MAX_ARGUMENT_LEN}
            rows={2}
            placeholder="One short line - why this side pumps harder."
            className="w-full rounded-2xl border border-line bg-surface-2 p-3 text-sm resize-none focus:outline-none focus:border-accent/40"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted">{argument.length}/{MAX_ARGUMENT_LEN}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPickedSide(null);
                  setArgument("");
                }}
                disabled={submitting}
                className="rounded-full px-4 py-2 text-sm font-medium text-muted border border-line transition-opacity disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || argument.trim().length === 0}
                className="rounded-full px-4 py-2 text-sm font-semibold bg-accent/15 text-accent border border-accent/30 transition-opacity disabled:opacity-50"
              >
                {submitting ? "Signing…" : "Commit on-chain"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex gap-3 flex-wrap justify-center">
          <button
            type="button"
            onClick={() => setPickedSide("A")}
            className="rounded-full px-4 py-2 text-sm font-semibold bg-long/15 text-long border border-long/30"
          >
            {a.emoji} Back {a.name}
          </button>
          <button
            type="button"
            onClick={() => setPickedSide("B")}
            className="rounded-full px-4 py-2 text-sm font-semibold bg-short/15 text-short border border-short/30"
          >
            {b.emoji} Back {b.name}
          </button>
        </div>
      )}

      {successMsg && <p className="text-sm text-long text-center">{successMsg}</p>}
      {error && (
        <div className="text-sm text-warn flex flex-col gap-1">
          <p>{error}</p>
          {lastMemoSig && (
            <a href={explorerUrl(lastMemoSig)} target="_blank" rel="noreferrer" className="underline break-all">
              Memo tx: {lastMemoSig}
            </a>
          )}
        </div>
      )}

      <div className="pt-2 border-t border-line flex flex-col gap-2">
        <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">The argument feed</h3>
        {sortedPositions.length === 0 ? (
          <p className="text-xs text-muted">No positions yet - be the first to make a case.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sortedPositions.map((p, i) => (
              <PositionRow key={`${p.wallet}-${p.placedAt}-${i}`} position={p} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function ResolvedDebateCard({ debate }: { debate: Debate }) {
  const a = basketInfo(debate.basketA);
  const b = basketInfo(debate.basketB);
  const sortedPositions = useMemo(
    () => [...debate.positions].sort((x, y) => x.placedAt - y.placedAt),
    [debate.positions]
  );

  const verdict =
    debate.outcome === "A"
      ? `${a.emoji} ${a.name} won`
      : debate.outcome === "B"
        ? `${b.emoji} ${b.name} won`
        : debate.outcome === "tie"
          ? "Tie"
          : "Void";

  return (
    <div className="debate-arena rounded-2xl border border-line p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-sm font-semibold">
          {a.emoji} {a.name} <span className="text-muted font-normal">vs</span> {b.emoji} {b.name}
        </p>
        <span
          className={`text-xs font-semibold rounded-full px-2.5 py-1 whitespace-nowrap ${
            debate.outcome === "A" || debate.outcome === "B"
              ? "bg-accent/15 text-accent border border-accent/30"
              : "bg-surface-2 text-muted"
          }`}
        >
          {verdict}
        </span>
      </div>
      <div className="flex items-center gap-6 text-xs text-muted">
        <span>
          {a.name}: <span className="num">{fmtChange(debate.actualChangeA)}</span> actual (baseline{" "}
          {fmtChange(debate.baselineChangeA)})
        </span>
        <span>
          {b.name}: <span className="num">{fmtChange(debate.actualChangeB)}</span> actual (baseline{" "}
          {fmtChange(debate.baselineChangeB)})
        </span>
      </div>
      {sortedPositions.length > 0 && (
        <ul className="flex flex-col gap-2">
          {sortedPositions.map((p, i) => (
            <PositionRow key={`${p.wallet}-${p.placedAt}-${i}`} position={p} outcome={debate.outcome} />
          ))}
        </ul>
      )}
    </div>
  );
}
