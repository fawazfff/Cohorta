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
