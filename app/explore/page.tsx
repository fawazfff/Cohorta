import type { Metadata } from "next";
export const metadata: Metadata = { title: "Explore open groups | Cohorta", description: "Open public commitments on Stellar Testnet. Read the terms before you join." };
import ExploreClient from "../components/ExploreClient";
export default function ExplorePage(){return <ExploreClient/>;}
