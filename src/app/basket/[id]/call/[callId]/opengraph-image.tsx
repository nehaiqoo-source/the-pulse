// Shareable 1200x630 "CALLED IT" / "MISSED" / "VOID" card for a single resolved (or still
// open) Call It prediction. Same next/og machinery as the basket's generic opengraph-image.
import { ImageResponse } from "next/og";
import { baskets } from "@/baskets";
import { readCalls } from "@/lib/calls";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 60;

function shortSig(sig: string): string {
  return `${sig.slice(0, 6)}…${sig.slice(-6)}`;
}

export default async function Image({ params }: { params: Promise<{ id: string; callId: string }> }) {
  const { id, callId } = await params;
  const basket = baskets.find((b) => b.id === id);
  const { data } = await readCalls();
  const call = data.calls.find((c) => c.id === callId && c.basketId === id);

  const stamp = !call
    ? "CALL IT"
    : !call.resolved
      ? "OPEN CALL"
      : call.outcome === "hit"
        ? "CALLED IT ✓"
        : call.outcome === "miss"
          ? "MISSED ✗"
          : "VOID";
  const stampColor =
    call?.resolved && call.outcome === "hit"
      ? "#16a34a"
      : call?.resolved && call.outcome === "miss"
        ? "#dc2626"
        : "#9ca3af";

  const direction = call?.direction ?? "—";
  const actual = call?.actualChangePct;
  const actualLabel = actual == null ? "pending" : `${actual >= 0 ? "+" : ""}${actual.toFixed(1)}%`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0b0d10",
          color: "#f5f5f5",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div style={{ fontSize: 110, display: "flex", lineHeight: 1 }}>{basket?.emoji ?? "📟"}</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 56, fontWeight: 700, display: "flex" }}>{basket?.name ?? id}</div>
            <div style={{ fontSize: 28, color: "#9ca3af", display: "flex" }}>
              {direction} call · {actualLabel} actual
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              fontSize: 64,
              fontWeight: 800,
              color: stampColor,
              border: `4px solid ${stampColor}`,
              borderRadius: 24,
              padding: "16px 40px",
              letterSpacing: 2,
            }}
          >
            {stamp}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 30, color: "#9ca3af", display: "flex" }}>The Pulse · Call It</div>
            <div style={{ fontSize: 24, color: "#6b7280", display: "flex" }}>
              {call ? `devnet tx ${shortSig(call.memoTxSig)}` : ""}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
