"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useWallet } from "./WalletProvider";
import { mainnetEnabled, MAINNET_GATE_MESSAGE, type CohortNetwork } from "@/lib/networks";

/**
 * Entry gate: choose Testnet or Mainnet before entering the app.
 * Choice persists in localStorage; switching later is available on
 * Start, Explore and Dashboard via NetworkSelector. The whole app is
 * scoped to the chosen network (Explore lists, wallet signing, creation).
 */
export default function NetworkGate() {
  const { network, setNetwork } = useWallet();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<CohortNetwork>("testnet");
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    try {
      setChosen(window.localStorage.getItem("cohorta-network-chosen") === "1");
    } catch {
      setChosen(true);
    }
  }, []);

  if (chosen !== false) return null;

  function enter() {
    setNetwork(picked);
    try {
      window.localStorage.setItem("cohorta-network-chosen", "1");
      window.localStorage.setItem("cohorta-network", picked);
    } catch {}
    setChosen(true);
  }

  return (
    <div className="network-gate-backdrop" role="dialog" aria-modal="true" aria-label="Choose your Stellar network">
      <div className="network-gate-card">
        <Image src="/cohorta-mark.svg" alt="" width={52} height={52} />
        <span className="micro-label">COHORTA · CHOOSE YOUR NETWORK</span>
        <h1>Testnet or Mainnet?</h1>
        <p>Pick where your groups live. You can switch later, but Testnet and Mainnet groups never mix.</p>
        <div className="network-options">
          <button type="button" aria-pressed={picked === "testnet"} className={picked === "testnet" ? "network-option active" : "network-option"} onClick={() => setPicked("testnet")}>
            <b>Stellar Testnet</b>
            <small>Free test USDC from faucets. No real money. Best for trying Cohorta and the judge demo.</small>
          </button>
          <button type="button" aria-pressed={picked === "mainnet"} className={picked === "mainnet" ? "network-option active mainnet" : "network-option mainnet"} onClick={() => setPicked("mainnet")}>
            <b>Stellar Mainnet</b>
            <small>Real USDC deposits, real XLM fees. You pay your own fees and deposits.</small>
          </button>
        </div>
        {picked === "mainnet" && (
          <>
            <p className="mainnet-warning" role="alert">
              <strong>Real money warning.</strong> Mainnet deposits are real USDC. The escrow contract has not been externally audited. {mainnetEnabled() ? "Only deposit what you can afford to lose." : MAINNET_GATE_MESSAGE}
            </p>
            <label className="network-gate-confirm">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              I understand Mainnet uses real money and the contract is unaudited.
            </label>
          </>
        )}
        <button type="button" className="primary-wide" disabled={picked === "mainnet" && !confirmed} onClick={enter}>
          Enter Cohorta on {picked === "mainnet" ? "Mainnet" : "Testnet"}
        </button>
        <small>Current saved network: {network}. Your choice is remembered on this device.</small>
      </div>
    </div>
  );
}
