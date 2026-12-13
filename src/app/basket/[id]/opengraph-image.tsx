// Shareable 1200x630 card for a basket, generated at request time with next/og.
// Next.js wires this up to the page's <meta> tags automatically (og:image /
// twitter:image) because of the file name + exported size/contentType below.
import { ImageResponse } from "next/og";
import { baskets } from "@/baskets";
import { fetchBasketSnapshot } from "@/lib/basketSnapshot";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 60;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const basket = baskets.find((b) => b.id === id);
  const snapshot = await fetchBasketSnapshot(id);

  const change = snapshot?.change24h ?? null;
  const isUp = (change ?? 0) >= 0;
  const changeLabel = change == null ? "—" : `${isUp ? "+" : ""}${change.toFixed(1)}%`;
  const changeColor = change == null ? "#9ca3af" : isUp ? "#16a34a" : "#dc2626";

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
            <div style={{ fontSize: 28, color: "#9ca3af", display: "flex", maxWidth: 820 }}>{basket?.why ?? ""}</div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 30, color: "#9ca3af", display: "flex" }}>The Pulse · what&apos;s moving in crypto</div>
          <div
            style={{
              display: "flex",
              fontSize: 48,
              fontWeight: 700,
              color: changeColor,
              background: "rgba(255,255,255,0.06)",
              borderRadius: 24,
              padding: "12px 32px",
            }}
          >
            {changeLabel} · 24h
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
