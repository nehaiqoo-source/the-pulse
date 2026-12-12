import { Feed } from "@/components/Feed";

export default function Home() {
  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            The Pulse <span aria-hidden>📟</span>
          </h1>
          <p className="text-muted text-sm sm:text-base max-w-xl">
            A quick, plain-English read on what&apos;s moving in crypto culture right now. No wallet, no login, no
            jargon - just the vibe.
          </p>
        </header>
        <Feed />
        <footer className="text-xs text-muted text-center pt-6 pb-2">
          Market data from CoinGecko, refreshed every minute. Not financial advice - just a vibe check.
        </footer>
      </div>
    </main>
  );
}
