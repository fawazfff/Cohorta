import assert from "node:assert/strict";
import test from "node:test";
import { Asset } from "@stellar/stellar-sdk";
import { NETWORKS, parseNetwork, networkConfig, explorerTxUrl, explorerContractUrl } from "../lib/networks.ts";

test("testnet is the default and mainnet never falls back to testnet config", () => {
  assert.equal(parseNetwork(undefined), "testnet");
  assert.equal(parseNetwork("stellar-mainnet"), "mainnet");
  assert.notEqual(NETWORKS.mainnet.passphrase, NETWORKS.testnet.passphrase);
  assert.notEqual(NETWORKS.mainnet.horizonUrl, NETWORKS.testnet.horizonUrl);
  assert.notEqual(NETWORKS.mainnet.rpcUrl, NETWORKS.testnet.rpcUrl);
  assert.equal(NETWORKS.mainnet.realMoney, true);
  assert.equal(NETWORKS.testnet.realMoney, false);
});

test("USDC SAC contract ids derive from the issuer on each network", () => {
  for (const cfg of [NETWORKS.testnet, NETWORKS.mainnet]) {
    assert.equal(new Asset("USDC", cfg.usdcIssuer).contractId(cfg.passphrase), cfg.usdcContract);
  }
});

test("explorer links are network scoped", () => {
  assert.match(explorerTxUrl("testnet", "abc"), /explorer\/testnet\/tx\/abc/);
  assert.match(explorerTxUrl("stellar-mainnet", "abc"), /explorer\/public\/tx\/abc/);
  assert.match(explorerContractUrl("mainnet", "CABC"), /explorer\/public\/contract\/CABC/);
  assert.equal(networkConfig("stellar-mainnet").dbValue, "stellar-mainnet");
});

import { parseNetworkParam, mainnetCreationEnabled, isSeededDemoId, CANONICAL_DEMO_ID } from "../lib/networks.ts";

test("strict network param: bogus is invalid, valid and missing pass", () => {
  assert.equal(parseNetworkParam("bogus"), null);
  assert.equal(parseNetworkParam("testnet"), "testnet");
  assert.equal(parseNetworkParam("stellar-testnet"), "testnet");
  assert.equal(parseNetworkParam("mainnet"), "mainnet");
  assert.equal(parseNetworkParam("stellar-mainnet"), "mainnet");
  assert.equal(parseNetworkParam(null), "testnet");
});

test("mainnet creation requires the server flag, not the public one", () => {
  const prevServer = process.env.COHORTA_MAINNET_ENABLED;
  const prevPublic = process.env.NEXT_PUBLIC_COHORTA_MAINNET_ENABLED;
  try {
    delete process.env.COHORTA_MAINNET_ENABLED;
    process.env.NEXT_PUBLIC_COHORTA_MAINNET_ENABLED = "true";
    assert.equal(mainnetCreationEnabled(), false);
    process.env.COHORTA_MAINNET_ENABLED = "true";
    assert.equal(mainnetCreationEnabled(), true);
  } finally {
    if (prevServer === undefined) delete process.env.COHORTA_MAINNET_ENABLED; else process.env.COHORTA_MAINNET_ENABLED = prevServer;
    if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_COHORTA_MAINNET_ENABLED; else process.env.NEXT_PUBLIC_COHORTA_MAINNET_ENABLED = prevPublic;
  }
});

test("seeded demo cohorts are identified as demo in code", () => {
  assert.equal(isSeededDemoId(CANONICAL_DEMO_ID), true);
  assert.equal(isSeededDemoId("00000000-0000-0000-0000-000000000000"), false);
});

import { friendlyWalletError, walletNetworkGuidance } from "../lib/networks.ts";

test("wallet network mismatch gets switch guidance, cancel stays plain", () => {
  assert.match(friendlyWalletError(new Error("Network passphrase mismatch"), "testnet"), /Switch your wallet to Stellar Testnet/);
  assert.match(friendlyWalletError(new Error("wrong network"), "mainnet"), /Switch your wallet to Stellar Mainnet/);
  assert.match(walletNetworkGuidance("testnet"), /Nothing was signed/);
  assert.equal(friendlyWalletError(new Error("User rejected"), "testnet"), "Wallet request was cancelled. Nothing was signed.");
});
