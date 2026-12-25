import type { Metadata } from "next";
export const metadata: Metadata = { title: "Start a commitment | Cohorta", description: "Create a group commitment with equal test USDC deposits on Stellar Testnet." };
import StartCommitment from "../components/StartCommitment";
export default function StartPage(){return <StartCommitment/>;}
