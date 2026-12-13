import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import SolanaProvider from "@/components/SolanaProvider";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "A feed for crypto culture, not a trading terminal. See what narrative baskets - meme coins, AI agents, dog coins, DePIN and more - are doing right now, in plain English. No wallet, no login, no jargon.";

export const metadata: Metadata = {
  title: "The Pulse · what's moving in crypto right now",
  description,
  openGraph: { title: "The Pulse", description, url: "/", siteName: "The Pulse", type: "website" },
  twitter: { card: "summary_large_image", title: "The Pulse", description },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${mono.variable} antialiased`}>
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
