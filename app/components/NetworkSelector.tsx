"use client";
import { useWallet } from "./WalletProvider";
import { mainnetEnabled, MAINNET_GATE_MESSAGE } from "@/lib/networks";

export default function NetworkSelector({ compact = false }: { compact?: boolean }) {
  const { network, setNetwork } = useWallet();
  return (
    <div className="network-selector" role="group" aria-label="Choose Stellar network">
      <span className="micro-label">NETWORK</span>
      <div className="network-options">
        <button type="button" aria-pressed={network === "testnet"} className={network === "testnet" ? "network-option active" : "network-option"} onClick={() => setNetwork("testnet")}>
          <b>Testnet</b><small>Free test USDC, no real money</small>
        </button>
        <button type="button" aria-pressed={network === "mainnet"} className={network === "mainnet" ? "network-option active mainnet" : "network-option mainnet"} onClick={() => setNetwork("mainnet")}>
          <b>Mainnet</b><small>Real USDC, real money</small>
        </button>
      </div>
      {!compact && <small>Your wallet must be set to the same network. If signing fails, switch the network inside your wallet extension to match.</small>}
      {network === "mainnet" && !compact && (
        <p className="mainnet-warning" role="alert">
          <strong>Mainnet is real money.</strong> Deposits are real USDC, fees are real XLM, and the escrow contract has not been externally audited. {mainnetEnabled() ? "Only deposit what you can afford to lose." : MAINNET_GATE_MESSAGE}
        </p>
      )}
    </div>
  );
}
