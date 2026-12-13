"use client";

// Wraps the app in Solana wallet-adapter context, pinned to devnet, so the "Call It"
// feature on basket pages can connect a wallet and sign a devnet memo transaction.
// No vault/stake here (unlike the sister app's Crier Market) - just connect + sign.
import { useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { clusterApiUrl } from "@solana/web3.js";

import "@solana/wallet-adapter-react-ui/styles.css";

const DEVNET_ENDPOINT = clusterApiUrl("devnet");

export default function SolanaProvider({ children }: { children: React.ReactNode }) {
  // Phantom is the primary target wallet; the wallet-standard registry picks up
  // any other installed wallet-standard wallet (Solflare, Backpack, etc.) automatically.
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);

  return (
    <ConnectionProvider endpoint={DEVNET_ENDPOINT}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
