// API for the "Call It" feature: public, timestamped Bullish/Bearish predictions on a
// basket, proven on-chain via a devnet memo transaction signed by the caller's own wallet.
// No money/staking here - the memo tx just pays its own tiny devnet network fee.
//
// GET  -> { calls: Call[] }, always fresh, fails soft to { calls: [] } rather than 500ing.
// POST -> creates a new open call, verifying the memo tx actually happened on devnet and
//         was signed by the claimed wallet, then appends it via writeCalls.
import { NextRequest, NextResponse } from "next/server";
import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { baskets } from "@/baskets";
import { fetchBasketSnapshot } from "@/lib/basketSnapshot";
import { readCalls, writeCalls, isOpenCall, type Call, type CallDirection } from "@/lib/calls";

export const dynamic = "force-dynamic";

const DIRECTIONS: CallDirection[] = ["Bullish", "Bearish"];
const BASKET_IDS = new Set(baskets.map((b) => b.id));

function devnetConnection(): Connection {
  return new Connection(clusterApiUrl("devnet"), "confirmed");
}

export async function GET() {
  try {
    const { data } = await readCalls();
    return NextResponse.json({ calls: data.calls });
  } catch (err) {
    console.error("[api/call] GET failed", err);
    return NextResponse.json({ calls: [] });
  }
}

interface PostBody {
  basketId?: unknown;
  wallet?: unknown;
  direction?: unknown;
  memoTxSig?: unknown;
}

export async function POST(req: NextRequest) {
  let body: PostBody;
  try {
    body = (await req.json()) as PostBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { basketId, wallet, direction, memoTxSig } = body;

  if (typeof basketId !== "string" || !BASKET_IDS.has(basketId)) {
    return NextResponse.json({ error: "Unknown basketId." }, { status: 400 });
  }
  if (typeof direction !== "string" || !DIRECTIONS.includes(direction as CallDirection)) {
    return NextResponse.json({ error: 'direction must be "Bullish" or "Bearish".' }, { status: 400 });
  }
  if (typeof wallet !== "string" || typeof memoTxSig !== "string" || !wallet || !memoTxSig) {
    return NextResponse.json({ error: "wallet and memoTxSig are required." }, { status: 400 });
  }

  let walletPubkey: PublicKey;
  try {
    walletPubkey = new PublicKey(wallet);
  } catch {
    return NextResponse.json({ error: "wallet is not a valid base58 pubkey." }, { status: 400 });
  }

  // Verify the memo transaction is real, succeeded, and was actually signed by this wallet.
  const connection = devnetConnection();
  let tx;
  try {
    tx = await connection.getTransaction(memoTxSig, { maxSupportedTransactionVersion: 0 });
  } catch (err) {
    console.error("[api/call] getTransaction failed", err);
    return NextResponse.json({ error: "Couldn't verify the memo transaction on devnet." }, { status: 502 });
  }
  if (!tx) {
    return NextResponse.json({ error: "Memo transaction not found on devnet." }, { status: 400 });
  }
  if (tx.meta?.err) {
    return NextResponse.json({ error: "Memo transaction failed on-chain." }, { status: 400 });
  }
  const accountKeys = tx.transaction.message.getAccountKeys();
  const signers: PublicKey[] = [];
  for (let i = 0; i < tx.transaction.signatures.length; i++) {
    const key = accountKeys.get(i);
    if (key) signers.push(key);
  }
  const signedByWallet = signers.some((k) => k.equals(walletPubkey));
  if (!signedByWallet) {
    return NextResponse.json({ error: "Memo transaction was not signed by the claimed wallet." }, { status: 400 });
  }

  // Duplicate-open-call guard: this wallet can't have two live calls on the same basket.
  const { data: current } = await readCalls();
  const hasOpenCall = current.calls.some(
    (c) => c.wallet === wallet && c.basketId === basketId && isOpenCall(c)
  );
  if (hasOpenCall) {
    return NextResponse.json(
      { error: "This wallet already has an open call on this basket." },
      { status: 409 }
    );
  }

  // Best-effort: fetch the basket's current change24h as the baseline. Never block on this.
  let baselineChangePct: number | null = null;
  try {
    const snapshot = await fetchBasketSnapshot(basketId);
    baselineChangePct = snapshot?.change24h ?? null;
  } catch (err) {
    console.warn("[api/call] fetchBasketSnapshot failed, using null baseline", err);
  }

  const createdAt = Date.now();
  const newCall: Call = {
    id: `${basketId}-${createdAt}`,
    basketId,
    wallet,
    direction: direction as CallDirection,
    createdAt,
    resolvesAt: createdAt + 24 * 3600 * 1000,
    memoTxSig,
    baselineChangePct,
    resolved: false,
    outcome: null,
    actualChangePct: null,
  };

  try {
    await writeCalls((existing) => ({ calls: [...existing.calls, newCall] }));
  } catch (err) {
    console.error("[api/call] writeCalls failed", err);
    return NextResponse.json({ error: "Failed to save the call. Try again." }, { status: 500 });
  }

  return NextResponse.json({ call: newCall }, { status: 201 });
}
