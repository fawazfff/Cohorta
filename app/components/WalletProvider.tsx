"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type WalletContextValue = {
  address: string | null;
  connecting: boolean;
  authenticated: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
};

const WalletContext = createContext<WalletContextValue | null>(null);
let kitReady = false;

async function getKit() {
  const [{ StellarWalletsKit }, { defaultModules }] = await Promise.all([
    import("@creit-tech/stellar-wallets-kit/sdk"),
    import("@creit-tech/stellar-wallets-kit/modules/utils"),
  ]);
  const { Networks } = await import("@stellar/stellar-sdk");
  if (!kitReady) {
    StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
    kitReady = true;
  }
  return { kit: StellarWalletsKit, networkPassphrase: Networks.TESTNET };
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { credentials: "same-origin" })
      .then((response) => response.json())
      .then((data) => {
        if (!active || !data.user) return;
        setAddress(data.user.address);
        setAuthenticated(true);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const { kit, networkPassphrase } = await getKit();
      const selected = await kit.authModal();
      const walletAddress = selected.address;
      const challengeResponse = await fetch("/api/auth/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: walletAddress }),
      });
      const challenge = await challengeResponse.json();
      if (!challengeResponse.ok) throw new Error(challenge.error || "Could not start wallet verification.");

      const signed = await kit.signTransaction(challenge.xdr, {
        address: walletAddress,
        networkPassphrase,
      });
      if (!signed.signedTxXdr) throw new Error("The wallet did not return a signed verification request.");

      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          address: walletAddress,
          signedXdr: signed.signedTxXdr,
        }),
      });
      const verification = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verification.error || "Wallet ownership could not be verified.");

      setAddress(walletAddress);
      setAuthenticated(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Wallet connection was cancelled or failed.");
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      const { kit } = await getKit();
      await kit.disconnect();
    } catch {
      // Clear the local session state even if the wallet extension is unavailable.
    }
    setAddress(null);
    setAuthenticated(false);
    setError(null);
  }, []);

  const value = useMemo(
    () => ({ address, connecting, authenticated, error, connect, disconnect }),
    [address, connecting, authenticated, error, connect, disconnect],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}


export async function getWalletSigner(address: string) {
  const { kit, networkPassphrase } = await getKit();
  return {
    address,
    signTransaction: async (xdr: string, options?: { address?: string; networkPassphrase?: string; submit?: boolean; submitUrl?: string }) => {
      const result = await kit.signTransaction(xdr, {
        ...options,
        address,
        networkPassphrase,
      });
      if (!result.signedTxXdr) throw new Error("The wallet did not return a signed transaction.");
      return { signedTxXdr: result.signedTxXdr, signerAddress: result.signerAddress };
    },
    signAuthEntry: async (authEntry: string, options?: { address?: string; networkPassphrase?: string }) => {
      const result = await kit.signAuthEntry(authEntry, {
        ...options,
        address,
        networkPassphrase,
      });
      if (!result.signedAuthEntry) throw new Error("The wallet did not sign the Soroban authorization request.");
      return { signedAuthEntry: result.signedAuthEntry, signerAddress: result.signerAddress };
    },
  };
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWallet must be used inside WalletProvider");
  return context;
}
