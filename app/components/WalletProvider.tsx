"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

type WalletContextValue = {
  address: string | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
};

const WalletContext = createContext<WalletContextValue | null>(null);
let kitReady = false;

async function getKit() {
  const [{ StellarWalletsKit }, { defaultModules }] = await Promise.all([
    import("@stellar-wallets-kit/kit"),
    import("@stellar-wallets-kit/kit/modules/utils"),
  ]);
  if (!kitReady) {
    StellarWalletsKit.init({ modules: defaultModules() });
    kitReady = true;
  }
  const { Networks } = await import("@stellar/stellar-sdk");
  StellarWalletsKit.setNetwork(Networks.TESTNET);
  return StellarWalletsKit;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const kit = await getKit();
      const result = await kit.authModal();
      setAddress(result.address);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Wallet connection was cancelled or failed.");
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setError(null);
  }, []);

  const value = useMemo(() => ({ address, connecting, error, connect, disconnect }), [address, connecting, error, connect, disconnect]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWallet must be used inside WalletProvider");
  return context;
}
