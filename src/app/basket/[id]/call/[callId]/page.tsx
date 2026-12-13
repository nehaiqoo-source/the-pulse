// A shareable permalink for a single "Call It" call. Its only job is to carry a
// CALLED IT/MISSED/VOID opengraph-image (see opengraph-image.tsx in this segment) and
// a real devnet Explorer link in its metadata, then send the visitor to the basket page.
import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";
import { baskets } from "@/baskets";
import { readCalls } from "@/lib/calls";

function explorerUrl(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

async function getCall(id: string, callId: string) {
  const basket = baskets.find((b) => b.id === id);
  if (!basket) return null;
  const { data } = await readCalls();
  const call = data.calls.find((c) => c.id === callId && c.basketId === id);
  if (!call) return null;
  return { basket, call };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; callId: string }>;
}): Promise<Metadata> {
  const { id, callId } = await params;
  const found = await getCall(id, callId);
  if (!found) return { title: "Call not found · The Pulse" };

  const { basket, call } = found;
  const stamp = !call.resolved ? "Open call" : call.outcome === "hit" ? "CALLED IT ✓" : call.outcome === "miss" ? "MISSED ✗" : "VOID";
  const title = `${stamp} · ${call.direction} on ${basket.name} · The Pulse`;
  const description = `${call.direction} call on ${basket.emoji} ${basket.name}. Proof on Solana devnet: ${explorerUrl(call.memoTxSig)}`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function CallPermalink({
  params,
}: {
  params: Promise<{ id: string; callId: string }>;
}) {
  const { id, callId } = await params;
  const found = await getCall(id, callId);
  if (!found) notFound();
  redirect(`/basket/${id}`);
}
