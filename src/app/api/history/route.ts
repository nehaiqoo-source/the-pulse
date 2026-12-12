// Serves data/history.json (one row per scheduled run, each basket's 24h change at
// that point in time) so the frontend can draw a short trend sparkline per basket.
// Read-only: a GitHub Action (scripts/history-logger.ts) appends to this file on a
// schedule and commits it; this route just reads whatever is in the deployed bundle.
import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

const FILE = path.join(process.cwd(), "data", "history.json");

export async function GET() {
  try {
    const raw = await readFile(FILE, "utf8");
    const history = JSON.parse(raw) as { rows: { t: number; changes: Record<string, number | null> }[] };
    return NextResponse.json(history);
  } catch {
    return NextResponse.json({ rows: [] });
  }
}
