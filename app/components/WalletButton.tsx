"use client";

import { useWallet } from "./WalletProvider";

/**
 * Shared wallet control for every header/flow.
 * Connected: shows the address and a Disconnect wallet button.
 * Disconnected: shows Connect wallet; nothing reconnects until clicked.
 */
export default function WalletButton({ className = "" }: { className?: string }) {
  const { address, authenticated, connecting, disconnecting, connect, disconnect } = useWallet();

  if (authenticated && address) {
    return (
      <span className={`wallet-control ${className}`}>
        <span className="wallet-address" title={address}>
          {address.slice(0, 5)}…{address.slice(-4)}
        </span>
        <button
          type="button"
          className="wallet-disconnect-button"
          disabled={disconnecting}
          onClick={() => void disconnect()}
        >
          {disconnecting ? "Disconnecting…" : "Disconnect wallet"}
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      className={`wallet-connect-button ${className}`}
      disabled={connecting}
      onClick={() => void connect()}
    >
      {connecting ? "Connecting…" : "Connect wallet"}
    </button>
  );
}
