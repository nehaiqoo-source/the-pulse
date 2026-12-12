# Superteam Earn submission - draft text

Ready-to-paste text for the submission form. Edit freely before submitting; this is a
starting draft, not final copy.

## Project name

The Pulse

## One-line pitch

A zero-friction news feed for crypto culture - plain-English "vibe" cards for meme
coins, AI agents, dog coins and more, no wallet or login required.

## Short description

The Pulse turns CoinGecko's crypto categories into a feed anyone can read, trader or
not. Instead of a candlestick chart, each "basket" - meme coins, AI agent tokens, dog
coins, cat coins, frog coins, DePIN, RWA and more - gets one plain-English sentence
grounded in real numbers, like "Dog Coins are having a good week - up 12%, led by
DOGE." Baskets are sorted by biggest movers by default, with A-Z and market-cap sort
options. There's no wallet to connect, no account to create, and no transaction of any
kind - the only personalization is an optional "save to watchlist" star that lives
entirely in your browser's `localStorage`. It's built to answer one question for a
normal person in five seconds: what's happening in crypto culture right now?

## CoinGecko API usage

- Server-side calls to the Pro `/coins/categories` endpoint for 13 tracked categories:
  market cap, 24h % change, 24h volume, and top-3 coin icon URLs.
- A batched `/coins/markets` call (by coin id) to get 24h price change for each
  basket's top-3 coins, so the generated sentence can name the biggest individual
  mover (e.g. "led by DOGE").
- Responses are revalidated roughly every 60 seconds so the feed stays close to live.
- The API key is read from a server-only environment variable and never reaches the
  browser.
- No LLM is used anywhere - the "vibe" sentences are deterministic templates driven
  entirely by the real numbers above.

## Track

Consumer Apps
