import { Feed } from "@/components/Feed";
import { SiteHeader } from "@/components/SiteHeader";

export default function Home() {
  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <SiteHeader active="feed" />
        </header>
        <Feed />
        <footer className="text-xs text-muted text-center pt-6 pb-2">
          Market data from CoinGecko, refreshed every minute. Not financial advice - just a vibe check.
        </footer>
      </div>
    </main>
  );
}
