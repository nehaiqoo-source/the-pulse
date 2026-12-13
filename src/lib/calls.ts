// Shared TypeScript shape + storage helpers for the "Call It" feature's data/calls.json.
//
// This file is the ONLY place that knows how to read/write calls.json, so both GET and
// POST in src/app/api/call/route.ts go through it. Storage has two backends, mirroring
// the pattern used by the sister app (the-crier's src/lib/predictions.ts):
//   - GitHub Contents API (production / Vercel): serverless functions don't share a
//     writable filesystem across invocations, so the file of record lives in the git
//     repo and we read/write it over the GitHub API.
//   - Local file fallback (dev): when PULSE_GITHUB_TOKEN isn't set (e.g. running
//     `next dev` on a laptop with no token configured yet), we read/write
//     data/calls.json on disk directly, so the whole flow can be exercised locally.
//
// The schema here is a contract shared with a second, independently-built agent
// (scripts/call-resolver.ts + .github/workflows/*) that resolves calls against real
// CoinGecko data. This file (and the API route built on top of it) only ever appends
// new entries - it never touches resolved/outcome/actualChangePct on existing ones;
// only the resolver does that.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import path from "node:path";

export type CallDirection = "Bullish" | "Bearish";

export type CallOutcome = "hit" | "miss" | "void";

export interface Call {
  /** `${basketId}-${createdAt}` */
  id: string;
  /** CoinGecko category slug, matches Basket["id"] in src/baskets.ts */
  basketId: string;
  /** base58 pubkey of the caller */
  wallet: string;
  direction: CallDirection;
  /** unix ms */
  createdAt: number;
  /** unix ms, ~24h after createdAt */
  resolvesAt: number;
  /** base58 signature of the devnet memo transaction proving this call's timestamp/wallet/basket/direction */
  memoTxSig: string;
  /** basket's change24h (from fetchBasketSnapshot) at the moment the call was created */
  baselineChangePct: number | null;
  resolved: boolean;
  outcome: CallOutcome | null;
  /** basket's change24h at resolution time */
  actualChangePct: number | null;
}

export interface CallsFile {
  calls: Call[];
}

const REPO_OWNER = "nehaiqoo-source";
const REPO_NAME = "the-pulse";
const FILE_PATH = "data/calls.json";
const BRANCH = "main";
const GITHUB_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${FILE_PATH}`;

const LOCAL_PATH = path.join(process.cwd(), "data", "calls.json");

function emptyFile(): CallsFile {
  return { calls: [] };
}

function parseCalls(raw: string): CallsFile {
  const parsed = JSON.parse(raw) as Partial<CallsFile>;
  if (!parsed || !Array.isArray(parsed.calls)) return emptyFile();
  return { calls: parsed.calls };
}

/** Result of a read: the parsed file plus whatever "version token" is needed to write it back. */
export interface ReadResult {
  data: CallsFile;
  /** GitHub blob sha when using the Contents API, otherwise undefined for local-file mode. */
  sha?: string;
  mode: "github" | "local";
}

function hasGithubToken(): boolean {
  return Boolean(process.env.PULSE_GITHUB_TOKEN);
}

function githubHeaders(): HeadersInit {
  return {
    Authorization: `Bearer ${process.env.PULSE_GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function readLocal(): Promise<ReadResult> {
  try {
    const raw = await readFile(LOCAL_PATH, "utf8");
    return { data: parseCalls(raw), mode: "local" };
  } catch {
    return { data: emptyFile(), mode: "local" };
  }
}

async function writeLocal(data: CallsFile): Promise<void> {
  await mkdir(dirname(LOCAL_PATH), { recursive: true });
  await writeFile(LOCAL_PATH, JSON.stringify(data, null, 2), "utf8");
}

async function readGithub(): Promise<ReadResult> {
  const res = await fetch(`${GITHUB_API}?ref=${BRANCH}`, {
    headers: githubHeaders(),
    cache: "no-store",
  });
  if (res.status === 404) {
    // File doesn't exist in the repo yet -- treat as an empty calls file.
    return { data: emptyFile(), mode: "github" };
  }
  if (!res.ok) {
    throw new Error(`GitHub Contents API GET failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { content: string; encoding: string; sha: string };
  const raw = Buffer.from(json.content, "base64").toString("utf8");
  return { data: parseCalls(raw), sha: json.sha, mode: "github" };
}

/** Reads calls.json via GitHub Contents API, falling back to the local file if no token is configured. */
export async function readCalls(): Promise<ReadResult> {
  if (!hasGithubToken()) {
    console.warn(
      "[calls] PULSE_GITHUB_TOKEN not set -- running in local-file fallback mode (data/calls.json on disk)."
    );
    return readLocal();
  }
  return readGithub();
}

/**
 * Writes calls.json back. In GitHub mode this retries on a 409 (stale sha) by
 * re-reading, re-applying `mutate`, and re-PUTting -- the resolver workflow may be
 * writing concurrently. `mutate` must be a pure function of the current data.
 */
export async function writeCalls(
  mutate: (current: CallsFile) => CallsFile,
  initial?: ReadResult
): Promise<void> {
  if (!hasGithubToken()) {
    const current = initial ?? (await readLocal());
    await writeLocal(mutate(current.data));
    return;
  }

  const maxAttempts = 3;
  let attempt = 0;
  let current = initial;
  for (;;) {
    attempt += 1;
    if (!current) current = await readGithub();
    const next = mutate(current.data);
    const content = Buffer.from(JSON.stringify(next, null, 2), "utf8").toString("base64");
    const body: Record<string, unknown> = {
      message: "add call",
      content,
      branch: BRANCH,
    };
    if (current.sha) body.sha = current.sha;

    const res = await fetch(GITHUB_API, {
      method: "PUT",
      headers: { ...githubHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return;
    if (res.status === 409 && attempt < maxAttempts) {
      // Stale sha -- someone else (e.g. the resolution engine) wrote in the meantime.
      // Re-fetch the latest and retry the mutation on top of it.
      current = undefined;
      continue;
    }
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub Contents API PUT failed: ${res.status} ${res.statusText} ${text}`);
  }
}

export function isOpenCall(call: Call, now: number = Date.now()): boolean {
  return !call.resolved && call.resolvesAt > now;
}
