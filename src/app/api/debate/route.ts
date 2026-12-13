// API for the "Basket Debates" feature: anyone can pick a side (A or B) of an open
// head-to-head debate between two baskets and leave a short public one-line argument,
// proven on-chain via a devnet memo transaction signed by the caller's own wallet.
// No money/staking here - the memo tx just pays its own tiny devnet network fee.
//
// This route only ever READS debates and APPENDS new positions to an existing OPEN
// debate. It never creates new debate entries and never touches resolved/outcome/
// actualChangeA/actualChangeB/baselineChangeA/baselineChangeB - that's owned entirely
// by a separate backend engine (scripts/debate-engine.ts + .github/workflows/*).
//
// GET  -> { debates: Debate[] }, always fresh, fails soft to { debates: [] } rather than 500ing.
// POST -> appends a new position to an open debate, verifying the memo tx actually
//         happened on devnet and was signed by the claimed wallet.
import { NextRequest, NextResponse } from "next/server";
import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import {
  readDebates,
  writeDebates,
  isOpenDebate,
  type Debate,
  type DebatePosition,
  type Side,
} from "@/lib/debates";

export const dynamic = "force-dynamic";

const SIDES: Side[] = ["A", "B"];
const MAX_ARGUMENT_LEN = 200;

function devnetConnection(): Connection {
  return new Connection(clusterApiUrl("devnet"), "confirmed");
}

export async function GET() {
  try {
    const { data } = await readDebates();
    return NextResponse.json({ debates: data.debates });
  } catch (err) {
    console.error("[api/debate] GET failed", err);
    return NextResponse.json({ debates: [] });
  }
}

interface PostBody {
  debateId?: unknown;
  wallet?: unknown;
  side?: unknown;
  argument?: unknown;
  memoTxSig?: unknown;
}

export async function POST(req: NextRequest) {
  let body: PostBody;
  try {
    body = (await req.json()) as PostBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { debateId, wallet, side, argument, memoTxSig } = body;

  if (typeof debateId !== "string" || !debateId) {
    return NextResponse.json({ error: "debateId is required." }, { status: 400 });
  }
  if (typeof side !== "string" || !SIDES.includes(side as Side)) {
    return NextResponse.json({ error: 'side must be "A" or "B".' }, { status: 400 });
  }
  if (typeof argument !== "string" || argument.trim().length === 0) {
    return NextResponse.json({ error: "argument is required." }, { status: 400 });
  }
  if (typeof wallet !== "string" || typeof memoTxSig !== "string" || !wallet || !memoTxSig) {
    return NextResponse.json({ error: "wallet and memoTxSig are required." }, { status: 400 });
  }

  // Forgiving on length: truncate rather than reject, to keep UX smooth.
  const trimmedArgument = argument.trim().slice(0, MAX_ARGUMENT_LEN);

  let walletPubkey: PublicKey;
  try {
    walletPubkey = new PublicKey(wallet);
  } catch {
    return NextResponse.json({ error: "wallet is not a valid base58 pubkey." }, { status: 400 });
  }

  const { data: current } = await readDebates();
  const debate = current.debates.find((d) => d.id === debateId);
  if (!debate) {
    return NextResponse.json({ error: "Unknown debateId." }, { status: 400 });
  }
  if (!isOpenDebate(debate)) {
    return NextResponse.json({ error: "This debate is no longer open." }, { status: 400 });
  }

  // Prevent a wallet from taking BOTH sides of the same debate. Taking the same side
  // again is allowed (not worth over-engineering against).
  const existingPosition = debate.positions.find((p) => p.wallet === wallet);
  if (existingPosition && existingPosition.side !== side) {
    return NextResponse.json(
      { error: "This wallet already took the other side of this debate." },
      { status: 400 }
    );
  }

  // Verify the memo transaction is real, succeeded, and was actually signed by this wallet.
  const connection = devnetConnection();
  let tx;
  try {
    tx = await connection.getTransaction(memoTxSig, { maxSupportedTransactionVersion: 0 });
  } catch (err) {
    console.error("[api/debate] getTransaction failed", err);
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

  const newPosition: DebatePosition = {
    wallet,
    side: side as Side,
    argument: trimmedArgument,
    memoTxSig,
    placedAt: Date.now(),
  };

  try {
    await writeDebates((existing) => ({
      debates: existing.debates.map((d): Debate =>
        d.id === debateId ? { ...d, positions: [...d.positions, newPosition] } : d
      ),
    }));
  } catch (err) {
    console.error("[api/debate] writeDebates failed", err);
    return NextResponse.json({ error: "Failed to save the position. Try again." }, { status: 500 });
  }

  return NextResponse.json({ position: newPosition }, { status: 201 });
}
