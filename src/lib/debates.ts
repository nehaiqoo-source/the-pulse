// Shared TypeScript shape + storage helpers for the "Basket Debates" feature's
// data/debates.json. This file is the ONLY place that knows how to read/write
// debates.json from the frontend side, so both GET and POST in
// src/app/api/debate/route.ts go through it. Storage has two backends, mirroring
// src/lib/calls.ts (the "Call It" feature's sister file in this same repo):
//   - GitHub Contents API (production / Vercel): serverless functions don't share a
//     writable filesystem across invocations, so the file of record lives in the git
//     repo and we read/write it over the GitHub API.
//   - Local file fallback (dev): when PULSE_GITHUB_TOKEN isn't set (e.g. running
//     `next dev` on a laptop with no token configured yet), we read/write
//     data/debates.json on disk directly, so the whole flow can be exercised locally.
//
// IMPORTANT: this schema and file are a contract shared with a second, independently
// built agent (scripts/debate-engine.ts + .github/workflows/*) that owns debate
// creation and resolution entirely. This file (and the API route built on top of it)
// only ever APPENDS new positions to an existing open debate - it never creates new
// debate entries, and it never touches resolved/outcome/actualChangeA/actualChangeB/
// baselineChangeA/baselineChangeB on any debate. Only the debate-engine does that.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import path from "node:path";

export type Side = "A" | "B";

export type DebateOutcome = "A" | "B" | "tie" | "void";

export interface DebatePosition {
  /** base58 pubkey of the wallet taking this position */
  wallet: string;
  side: Side;
  /** short text, max ~200 chars, the public one-line argument/case for this side */
  argument: string;
  /** base58 signature of the devnet memo transaction proving this position's timestamp/wallet/side */
  memoTxSig: string;
  /** unix ms */
  placedAt: number;
}

export interface Debate {
  /** `${basketA}-vs-${basketB}-${createdAt}` */
  id: string;
  /** CoinGecko category slug, matches Basket["id"] in src/baskets.ts */
  basketA: string;
  /** CoinGecko category slug, matches Basket["id"] in src/baskets.ts */
  basketB: string;
  /** unix ms */
  createdAt: number;
  /** unix ms, ~24h after createdAt */
  resolvesAt: number;
  resolved: boolean;
  outcome: DebateOutcome | null;
  /** basketA's change24h at the moment the debate was created */
  baselineChangeA: number | null;
  /** basketB's change24h at the moment the debate was created */
  baselineChangeB: number | null;
  /** basketA's change24h at resolution time */
  actualChangeA: number | null;
  /** basketB's change24h at resolution time */
  actualChangeB: number | null;
  positions: DebatePosition[];
}

export interface DebatesFile {
  debates: Debate[];
}

const REPO_OWNER = "nehaiqoo-source";
const REPO_NAME = "the-pulse";
const FILE_PATH = "data/debates.json";
const BRANCH = "main";
const GITHUB_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${FILE_PATH}`;

const LOCAL_PATH = path.join(process.cwd(), "data", "debates.json");

function emptyFile(): DebatesFile {
  return { debates: [] };
}

function parseDebates(raw: string): DebatesFile {
  const parsed = JSON.parse(raw) as Partial<DebatesFile>;
  if (!parsed || !Array.isArray(parsed.debates)) return emptyFile();
  return { debates: parsed.debates };
}

/** Result of a read: the parsed file plus whatever "version token" is needed to write it back. */
export interface ReadResult {
  data: DebatesFile;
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
    return { data: parseDebates(raw), mode: "local" };
  } catch {
    return { data: emptyFile(), mode: "local" };
  }
}

async function writeLocal(data: DebatesFile): Promise<void> {
  await mkdir(dirname(LOCAL_PATH), { recursive: true });
  await writeFile(LOCAL_PATH, JSON.stringify(data, null, 2), "utf8");
}

async function readGithub(): Promise<ReadResult> {
  const res = await fetch(`${GITHUB_API}?ref=${BRANCH}`, {
    headers: githubHeaders(),
    cache: "no-store",
  });
  if (res.status === 404) {
    // File doesn't exist in the repo yet -- treat as an empty debates file.
    return { data: emptyFile(), mode: "github" };
  }
  if (!res.ok) {
    throw new Error(`GitHub Contents API GET failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { content: string; encoding: string; sha: string };
  const raw = Buffer.from(json.content, "base64").toString("utf8");
  return { data: parseDebates(raw), sha: json.sha, mode: "github" };
}

/** Reads debates.json via GitHub Contents API, falling back to the local file if no token is configured. */
export async function readDebates(): Promise<ReadResult> {
  if (!hasGithubToken()) {
    console.warn(
      "[debates] PULSE_GITHUB_TOKEN not set -- running in local-file fallback mode (data/debates.json on disk)."
    );
    return readLocal();
  }
  return readGithub();
}

/**
 * Writes debates.json back. In GitHub mode this retries on a 409 (stale sha) by
 * re-reading, re-applying `mutate`, and re-PUTting -- the debate-engine workflow
 * (owned by a different agent, creating/resolving debates) may be writing
 * concurrently. `mutate` must be a pure function of the current data.
 */
export async function writeDebates(
  mutate: (current: DebatesFile) => DebatesFile,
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
      message: "add debate position",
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
      // Stale sha -- someone else (e.g. the debate-engine) wrote in the meantime.
      // Re-fetch the latest and retry the mutation on top of it.
      current = undefined;
      continue;
    }
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub Contents API PUT failed: ${res.status} ${res.statusText} ${text}`);
  }
}

export function isOpenDebate(debate: Debate, now: number = Date.now()): boolean {
  return !debate.resolved && debate.resolvesAt > now;
}
