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
export function mainnetEnabled(): boolean {
  return (
    process.env.COHORTA_MAINNET_ENABLED === "true" ||
    process.env.NEXT_PUBLIC_COHORTA_MAINNET_ENABLED === "true"
  );
}

export const MAINNET_GATE_MESSAGE =
  "Mainnet groups are not open yet. The escrow contract has not been externally audited, so Cohorta will not take real-money deposits until that audit is done. Testnet groups work fully and cost nothing.";

export function explorerTxUrl(network: CohortNetwork | string | null | undefined, hash: string) {
  return `${networkConfig(network).explorerBase}/tx/${hash}`;
}

export function explorerContractUrl(network: CohortNetwork | string | null | undefined, contractId: string) {
  return `${networkConfig(network).explorerBase}/contract/${contractId}`;
}
