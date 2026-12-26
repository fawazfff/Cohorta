"use client";

import { useWallet } from "./WalletProvider";

/**
 * Shared wallet control for every header/flow.
 * Connected: shows the address and a Disconnect wallet button.
 * Disconnected: shows Connect wallet; nothing reconnects until clicked.
 */
export default function WalletButton({ className = "" }: { className?: string }) {
  const { address, authenticated, connecting, disconnecting, connect, disconnect, network, error } = useWallet();

  if (authenticated && address) {
    return (
      <span className={`wallet-control ${className}`}>
        <span className={`network-badge ${network}`}>{network.toUpperCase()}</span>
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
    <span className={`wallet-control ${className}`}>
      <span className={`network-badge ${network}`}>{network.toUpperCase()}</span>
      <button
        type="button"
        className="wallet-connect-button"
        disabled={connecting}
        onClick={() => void connect()}
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
      {error && <span role="alert" style={{ fontSize: 11, fontWeight: 650, color: "#b3261e", maxWidth: 280 }}>{error}</span>}
    </span>
  );
}
