"use client";

import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMemo, useState } from "react";

// POURQUOI: Les clés privées OrbitFlare et Jupiter restent strictement côté serveur (API Routes BFF).
// Le ConnectionProvider côté client sert uniquement de contexte Wallet Adapter pour la signature non-custodiale.
const CLIENT_ADAPTER_ENDPOINT = "https://api.mainnet-beta.solana.com";

/**
 * Top-level client providers wrapping TanStack Query and Solana Wallet Standard
 * (Solflare + Phantom explicitly registered so both desktop extensions and mobile
 * in-app browsers connect seamlessly).
 */
export function SolaryProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  const wallets = useMemo(() => [new SolflareWalletAdapter(), new PhantomWalletAdapter()], []);

  return (
    <QueryClientProvider client={queryClient}>
      <ConnectionProvider endpoint={CLIENT_ADAPTER_ENDPOINT}>
        <WalletProvider wallets={wallets} autoConnect={false}>
          {children}
        </WalletProvider>
      </ConnectionProvider>
    </QueryClientProvider>
  );
}
