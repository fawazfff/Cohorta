"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { parseNetwork, type CohortNetwork } from "@/lib/networks";

type WalletContextValue = {
  network: CohortNetwork;
  setNetwork: (network: CohortNetwork) => void;
  address: string | null;
  connecting: boolean;
  authenticated: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
};

const WalletContext = createContext<WalletContextValue | null>(null);
let kitReady = false;

let kitNetwork: CohortNetwork = "testnet";
async function getKit(network: CohortNetwork = kitNetwork) {
  const [{ StellarWalletsKit }, { defaultModules }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/modules/utils"),
  ]);
  const { Networks } = await import("@stellar/stellar-sdk");
  const passphrase = (network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET);
  if (!kitReady) {
    StellarWalletsKit.init({ modules: defaultModules(), network: passphrase });
    kitReady = true;
  } else if (kitNetwork !== network) {
    StellarWalletsKit.setNetwork(passphrase);
  }
  kitNetwork = network;
  return { kit: StellarWalletsKit, networkPassphrase: passphrase };
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [network, setNetworkState] = useState<CohortNetwork>("testnet");
  const setNetwork = useCallback((next: CohortNetwork) => {
    setNetworkState(next);
    try { window.localStorage.setItem("cohorta-network", next); } catch {}
    void getKit(next).catch(() => undefined);
  }, []);
  useEffect(() => {
    try {
      const saved = parseNetwork(window.localStorage.getItem("cohorta-network"));
      setNetworkState(saved);
    } catch {}
  }, []);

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
      const { kit, networkPassphrase } = await getKit(network);
      const selected = await kit.authModal();
      const walletAddress = selected.address;
      const challengeResponse = await fetch("/api/auth/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: walletAddress, network }),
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
  }, [network]);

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
    () => ({ address, connecting, authenticated, error, connect, disconnect, network, setNetwork }),
    [address, connecting, authenticated, error, connect, disconnect, network, setNetwork],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}


export async function getWalletSigner(address: string, network: CohortNetwork = "testnet") {
  const { kit, networkPassphrase } = await getKit(network);
  return {
    address,
    signTransaction: async (xdr: string, options?: { address?: string; networkPassphrase?: string; submit?: boolean; submitUrl?: string }) => {
      const result = await kit.signTransaction(xdr, { ...options, address, networkPassphrase });
      if (!result.signedTxXdr) throw new Error("The wallet did not return a signed transaction.");
      return { signedTxXdr: result.signedTxXdr, signerAddress: result.signerAddress };
    },
    signAuthEntry: async (authEntry: string, options?: { address?: string; networkPassphrase?: string }) => {
      const result = await kit.signAuthEntry(authEntry, { ...options, address, networkPassphrase });
      if (!result.signedAuthEntry) throw new Error("The wallet did not return a signed authorization.");
      return { signedAuthEntry: result.signedAuthEntry, signerAddress: result.signerAddress };
    },
  };
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWallet must be used inside WalletProvider");
  return context;
}
