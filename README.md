# The Pulse

A feed for crypto culture, not a trading terminal.

The Pulse shows what narrative "baskets" of crypto - meme coins, AI agent tokens, dog
coins, cat coins, frog coins, DePIN, RWA, and more - are doing right now, in one plain
sentence each. No candlestick charts, no leverage, no jargon: just "Dog Coins are
having a good week - up 12%, led by DOGE."

Built for the CoinGecko × Superteam **Long Tail** hackathon, Consumer Apps track.

## Why this is a Consumer App, not a trading tool

- **No wallet.** Nothing to connect, nothing to sign, nothing to fund.
- **No login, no account, no backend database.** Open the page and it works.
- **No transactions of any kind.** You can't buy, sell, or trade anything here.
- **Plain language over jargon.** Every card is a sentence a non-trader can read in two
  seconds, not a chart that needs interpretation.
- **Optional personalization with zero friction.** Saving a basket to "My Watchlist" is
  a tap that writes to `localStorage` in your own browser - no sign-up required, and
  nothing is sent to any server.

Think "a news feed for crypto narratives," not a terminal.

## How it uses the CoinGecko API

- Calls CoinGecko's Pro `/coins/categories` endpoint server-side (API key never reaches
  the browser) to get market cap, 24h change, volume and top-3 coin icons for 13
  tracked categories (the same category list used in the author's other hackathon
  project, [The Pit](../long-tail-perps)).
- Makes one additional `/coins/markets` call (batched by id) to pull 24h price change
  for each basket's top-3 coins, so the vibe sentence can name whichever one moved the
  most (e.g. "led by DOGE").
- Both calls are revalidated roughly every 60 seconds (`export const revalidate = 60`
  in the route handler, plus a 60s `next: { revalidate }` on each `fetch`), so the app
  stays close to live without hammering the API.
- `/coins/categories` only returns a current snapshot (no history), so there is no
  sparkline in v1 - just the real 24h % change number. See "Future: history" below for
  the stepping stone that's already in place for that.

## The "vibe" sentence

Fully deterministic - **no LLM calls**. `src/lib/vibe.ts` picks a tone word from
thresholds on the 24h market-cap change (`exploding` / `pumping` / `having a good
week` / `holding steady` / `cooling off` / `getting rekt` / `in freefall`), and names
the basket's biggest mover among its top-3 coins when the direction is informative.
Every number in the sentence is real data from the API call above.

## Project layout

- `src/baskets.ts` - the 13 tracked CoinGecko categories, with emoji and a one-line
  "why this basket exists" blurb per category (hand-written, for personality).
- `src/app/api/categories/route.ts` - server route that talks to CoinGecko.
- `src/lib/vibe.ts` - the plain-English sentence generator.
- `src/lib/useWatchlist.ts` - the `localStorage`-backed watchlist hook.
- `src/components/Feed.tsx` - fetches the snapshot, handles sorting and the watchlist
  filter.
- `src/components/BasketCard.tsx` - one basket's card.
- `scripts/history-logger.ts` - optional local logger, see below.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in COINGECKO_API_KEY
npm run dev
```

Open http://localhost:3000 (or whatever port it prints if 3000 is busy).

### Checks

```bash
npx tsc --noEmit
npx eslint .
npm run build
```

## Future: history / sparklines (not built yet)

`scripts/history-logger.ts` is a small, self-contained script that appends one JSON
row (each basket's 24h change) to `data/history.json` when run. It's a stepping stone
toward real sparklines, nothing more - there is **no scheduler and no publishing step**
wired up yet. The natural next step (modeled on `long-tail-perps/scripts/history.ts`)
would be a GitHub Action that runs this on a cron and commits `history.json` to a
dedicated `history` branch, the same way the author's other hackathon project does it.
That's deliberately out of scope for this submission.

## Status: local only

This project has been built and verified **entirely locally**. There is no public
GitHub repository and no live deployment yet - publishing (a public repo) and
deploying (Vercel) are the next step, to be done separately.
