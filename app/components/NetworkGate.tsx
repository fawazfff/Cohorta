"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useWallet } from "./WalletProvider";
import { mainnetEnabled, MAINNET_GATE_MESSAGE, parseNetwork, type CohortNetwork } from "@/lib/networks";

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
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      // Respect the saved network as the initial pick.
      setPicked(parseNetwork(window.localStorage.getItem("cohorta-network")));
      setChosen(window.localStorage.getItem("cohorta-network-chosen") === "1");
    } catch {
      setChosen(true);
    }
  }, []);

  // Accessibility: focus into the dialog, trap Tab inside it, and let
  // Escape dismiss keeping the saved network.
  useEffect(() => {
    if (chosen !== false) return;
    const card = cardRef.current;
    card?.querySelector<HTMLElement>(".network-option.active, button")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); dismiss(); return; }
      if (e.key !== "Tab" || !card) return;
      const focusables = Array.from(card.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href]'));
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, picked]);

  if (chosen !== false) return null;

  function dismiss() {
    // Escape: keep the saved network, just close the gate.
    try { window.localStorage.setItem("cohorta-network-chosen", "1"); } catch {}
    setChosen(true);
  }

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
      <div className="network-gate-card" ref={cardRef}>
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
