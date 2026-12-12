// The narrative "baskets" The Pulse tracks. Each maps to a CoinGecko category
// (same categories used in the-pit, the user's other hackathon project).
// Kept as a typed module (not raw JSON) so the emoji/why fields stay easy to read and edit.

export interface Basket {
  id: string; // CoinGecko category slug
  symbol: string;
  name: string;
  emoji: string;
  /** One short, hand-written line on why this basket is worth watching. */
  why: string;
}

export const baskets: Basket[] = [
  {
    id: "meme-token",
    symbol: "MEME",
    name: "Meme Coins",
    emoji: "🐸",
    why: "The internet's favorite way to gamble on a joke.",
  },
  {
    id: "artificial-intelligence",
    symbol: "AI",
    name: "AI Tokens",
    emoji: "🤖",
    why: "Crypto's bet on compute, data and machine intelligence.",
  },
  {
    id: "ai-agents",
    symbol: "AGENTS",
    name: "AI Agent Tokens",
    emoji: "🧠",
    why: "Tokens for bots that trade, post and build on their own.",
  },
  {
    id: "solana-meme-coins",
    symbol: "SOLMEME",
    name: "Solana Memes",
    emoji: "☀️",
    why: "The fastest, loudest corner of meme coin trading.",
  },
  {
    id: "depin",
    symbol: "DEPIN",
    name: "DePIN",
    emoji: "📡",
    why: "Crypto paying people to run real-world wireless, storage and sensors.",
  },
  {
    id: "real-world-assets-rwa",
    symbol: "RWA",
    name: "Real-World Assets",
    emoji: "🏛️",
    why: "Treasuries, credit and real estate, moved on-chain.",
  },
  {
    id: "dog-themed-coins",
    symbol: "DOGS",
    name: "Dog Coins",
    emoji: "🐕",
    why: "DOGE started it, and the leash never got shorter.",
  },
  {
    id: "cat-themed-coins",
    symbol: "CATS",
    name: "Cat Coins",
    emoji: "🐱",
    why: "Smaller than the dog pack, just as chaotic.",
  },
  {
    id: "frog-themed-coins",
    symbol: "FROGS",
    name: "Frog Coins",
    emoji: "🐸",
    why: "PEPE's extended family, still hopping.",
  },
  {
    id: "pump-fun",
    symbol: "PUMP",
    name: "Pump.fun Coins",
    emoji: "🎰",
    why: "Solana's meme coin factory, built for speed.",
  },
  {
    id: "prediction-markets",
    symbol: "PREDICT",
    name: "Prediction Markets",
    emoji: "🎲",
    why: "A bet on betting itself: tokens for forecasting markets.",
  },
  {
    id: "privacy-coins",
    symbol: "PRIVACY",
    name: "Privacy Coins",
    emoji: "🕶️",
    why: "Payments built to stay off the public ledger.",
  },
  {
    id: "gaming",
    symbol: "GAMING",
    name: "Crypto Gaming",
    emoji: "🎮",
    why: "Tokens for blockchain games and the platforms behind them.",
  },
];
