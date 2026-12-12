// Deterministic, plain-English "vibe" sentence for a basket. No LLM calls -
// just a template driven by real numbers (24h % change, and the biggest mover
// among the top-3 coins when we have one).

import type { Mover } from "@/app/api/categories/route";

export function toneWord(change: number): string {
  if (change >= 15) return "exploding";
  if (change >= 7) return "pumping";
  if (change >= 2) return "having a good week";
  if (change >= -2) return "holding steady";
  if (change >= -7) return "cooling off";
  if (change >= -15) return "getting rekt";
  return "in freefall";
}

export function toneEmoji(change: number): string {
  if (change >= 7) return "🚀";
  if (change >= 2) return "📈";
  if (change >= -2) return "😐";
  if (change >= -7) return "📉";
  return "💀";
}

function titleCase(s: string): string {
  return s
    .split(/[\s-]+/)
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export function vibeSentence(basketName: string, change24h: number | null, mover: Mover | null): string {
  if (change24h == null) {
    return `${basketName} data is still loading in.`;
  }
  const tone = toneWord(change24h);
  const pct = Math.abs(change24h).toFixed(1);
  const direction = change24h >= 0 ? "up" : "down";
  const base = `${basketName} are ${tone} — ${direction} ${pct}% today`;

  if (!mover) return `${base}.`;

  const moverName = titleCase(mover.name);
  const moverDirection = mover.change24h >= 0 ? "up" : "down";
  const moverPct = Math.abs(mover.change24h).toFixed(1);
  const moverLabel = `${moverDirection} ${moverPct}%`;

  // When the basket itself is basically flat, "led by" (implying it drove the move) doesn't
  // make sense regardless of the mover's own direction - describe it as the standout instead.
  if (Math.abs(change24h) < 2) {
    return `${base}. Biggest swing: ${mover.symbol.toUpperCase()} (${moverLabel}).`;
  }
  const sameDirection = Math.sign(mover.change24h) === Math.sign(change24h);
  if (sameDirection) {
    return `${base}, led by ${mover.symbol.toUpperCase()} (${moverLabel}).`;
  }
  return `${base}, even as ${moverName} swims against the current (${moverLabel}).`;
}
