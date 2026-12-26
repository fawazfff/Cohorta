import { Networks } from "@stellar/stellar-sdk";

export type CohortNetwork = "testnet" | "mainnet";

export type NetworkConfig = {
  id: CohortNetwork;
  dbValue: "stellar-testnet" | "stellar-mainnet";
  label: string;
  passphrase: string;
  horizonUrl: string;
  rpcUrl: string;
  usdcIssuer: string;
  usdcContract: string;
  explorerBase: string;
  realMoney: boolean;
};

export const NETWORKS: Record<CohortNetwork, NetworkConfig> = {
  testnet: {
    id: "testnet",
    dbValue: "stellar-testnet",
    label: "Stellar Testnet",
    passphrase: Networks.TESTNET,
    horizonUrl: process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL || "https://horizon-testnet.stellar.org",
    rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org",
    usdcIssuer: process.env.NEXT_PUBLIC_STELLAR_TESTNET_USDC_ISSUER || "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    usdcContract: process.env.NEXT_PUBLIC_STELLAR_TESTNET_USDC_CONTRACT || "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    explorerBase: "https://stellar.expert/explorer/testnet",
    realMoney: false,
  },
  mainnet: {
    id: "mainnet",
    dbValue: "stellar-mainnet",
    label: "Stellar Mainnet",
    passphrase: Networks.PUBLIC,
    horizonUrl: process.env.NEXT_PUBLIC_STELLAR_MAINNET_HORIZON_URL || "https://horizon.stellar.org",
    rpcUrl: process.env.NEXT_PUBLIC_STELLAR_MAINNET_RPC_URL || "https://soroban-rpc.mainnet.stellar.gateway.fm",
    // Circle USDC on Stellar mainnet.
    usdcIssuer: process.env.NEXT_PUBLIC_STELLAR_MAINNET_USDC_ISSUER || "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    usdcContract: process.env.NEXT_PUBLIC_STELLAR_MAINNET_USDC_CONTRACT || "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    explorerBase: "https://stellar.expert/explorer/public",
    realMoney: true,
  },
};

export function parseNetwork(value: unknown): CohortNetwork {
  return value === "mainnet" || value === "stellar-mainnet" ? "mainnet" : "testnet";
}

/** Strict parse for API query params: missing means testnet default,
 *  a present-but-unknown value is invalid (null) so routes can 400
 *  instead of silently serving testnet data. */
export function parseNetworkParam(value: string | null): CohortNetwork | null {
  if (value === null || value === "") return "testnet";
  if (value === "testnet" || value === "stellar-testnet") return "testnet";
  if (value === "mainnet" || value === "stellar-mainnet") return "mainnet";
  return null;
}

/** Seeded demo cohorts. The canonical demo and its retired duplicate
 *  were seeded before is_demo existed, so their DB flag is false.
 *  Identify them in code so they are always labelled demo; no data
 *  is deleted and the canonical cohort keeps working. */
export const CANONICAL_DEMO_ID = "94a0669a-c5eb-461f-8aab-f4cdd953c3b2";
export const RETIRED_DEMO_ID = "9fd9c1fc-f955-4c86-b716-df84fdce15f3";
export function isSeededDemoId(id: string): boolean {
  return id === CANONICAL_DEMO_ID || id === RETIRED_DEMO_ID;
}

export function networkFromDb(value: unknown): CohortNetwork {
  return parseNetwork(value);
}

export function networkConfig(network: CohortNetwork | string | null | undefined): NetworkConfig {
  return NETWORKS[parseNetwork(network)];
}

/**
 * Mainnet creation is gated until the contract is audited and the operator
 * explicitly enables it. The selector and all plumbing are live; flipping
 * COHORTA_MAINNET_ENABLED=true (server) and
 * NEXT_PUBLIC_COHORTA_MAINNET_ENABLED=true (client) opens creation.
 * Nobody deploys or spends anything by flipping the flag alone: each
 * organiser still deploys their own escrow from their own wallet.
 */
/** UI display only: what the client bundle can see. */
export function mainnetEnabled(): boolean {
  return process.env.NEXT_PUBLIC_COHORTA_MAINNET_ENABLED === "true";
}

/** Server-side creation gate: requires the server flag specifically.
 *  A public/client flag alone must never open real-money creation. */
export function mainnetCreationEnabled(): boolean {
  return process.env.COHORTA_MAINNET_ENABLED === "true";
}

export const MAINNET_GATE_MESSAGE =
  "Mainnet groups are not open yet. The escrow contract has not been externally audited, so Cohorta will not take real-money deposits until that audit is done. Testnet groups work fully and cost nothing.";

export function explorerTxUrl(network: CohortNetwork | string | null | undefined, hash: string) {
  return `${networkConfig(network).explorerBase}/tx/${hash}`;
}

export function explorerContractUrl(network: CohortNetwork | string | null | undefined, contractId: string) {
  return `${networkConfig(network).explorerBase}/contract/${contractId}`;
}

/** Guidance when the wallet extension itself is set to the other network.
 *  Stellar wallets (Freighter etc.) keep their own network setting; signing
 *  a Testnet challenge while the wallet is on Public (or vice versa) fails
 *  with a cryptic passphrase error unless we explain the switch. */
export function walletNetworkGuidance(network: CohortNetwork): string {
  const cfg = NETWORKS[network];
  const other = network === "testnet" ? "Mainnet (Public)" : "Testnet";
  return `Your wallet is probably set to ${other}. Switch your wallet to ${cfg.label} (in Freighter: open the extension, network menu at the top), or change the Cohorta network above, then try again. Nothing was signed.`;
}

export function friendlyWalletError(cause: unknown, network: CohortNetwork): string {
  const raw = cause instanceof Error ? cause.message : String(cause ?? "");
  if (/passphrase|network.*(mismatch|match|different|wrong)|wrong network|not.*same network/i.test(raw)) {
    return walletNetworkGuidance(network);
  }
  if (/reject|denied|cancel|closed|declin/i.test(raw)) {
    return "Wallet request was cancelled. Nothing was signed.";
  }
  return raw || "Wallet connection was cancelled or failed. Nothing was signed.";
}
