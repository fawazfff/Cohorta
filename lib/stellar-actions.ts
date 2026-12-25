import {
  Address,
  Asset,
  BASE_FEE,
  Horizon,
  Operation,
  Transaction,
  TransactionBuilder,
  rpc,
} from "@stellar/stellar-sdk";
import { AssembledTransaction, Client, NULL_ACCOUNT } from "@stellar/stellar-sdk/contract";
import { COHORTA_ESCROW_WASM_HASH } from "@/lib/escrow-wasm-hash";
import { networkConfig, type CohortNetwork } from "@/lib/networks";

export type WalletSigner = {
  address: string;
  signTransaction: (xdr: string, options?: { address?: string; networkPassphrase?: string; submit?: boolean; submitUrl?: string }) => Promise<{ signedTxXdr: string; signerAddress?: string }>;
  signAuthEntry: (authEntry: string, options?: { address?: string; networkPassphrase?: string }) => Promise<{ signedAuthEntry: string; signerAddress?: string }>;
};


function transactionHash(sent: { getTransactionResponse?: { txHash?: string }; sendTransactionResponse?: { hash?: string } }) {
  const hash = sent.getTransactionResponse?.txHash || sent.sendTransactionResponse?.hash;
  if (!hash) throw new Error("The network did not return a transaction hash.");
  return hash;
}

function unwrapContractResult(value: unknown) {
  if (value && typeof value === "object" && "isErr" in value && typeof value.isErr === "function" && value.isErr()) {
    const result = value as { unwrapErr?: () => { message?: string } };
    throw new Error(result.unwrapErr?.().message || "The escrow contract rejected this transaction.");
  }
}

export async function ensureUsdcTrustline(address: string, signer: WalletSigner, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const horizon = new Horizon.Server(cfg.horizonUrl);
  const account = await horizon.loadAccount(address);
  const existing = account.balances.find(
    (balance) => "asset_code" in balance && balance.asset_code === "USDC" && "asset_issuer" in balance && balance.asset_issuer === cfg.usdcIssuer,
  );
  if (existing && "balance" in existing) {
    return { created: false, balance: Number(existing.balance) };
  }

  const asset = new Asset("USDC", cfg.usdcIssuer);
  const transaction = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: cfg.passphrase,
  })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(180)
    .build();

  const signed = await signer.signTransaction(transaction.toXDR(), {
    address,
    networkPassphrase: cfg.passphrase,
  });
  const signedTransaction = TransactionBuilder.fromXDR(signed.signedTxXdr, cfg.passphrase) as Transaction;
  await horizon.submitTransaction(signedTransaction);
  return { created: true, balance: 0 };
}

export async function deployCommitmentEscrow(input: {
  signer: WalletSigner;
  tokenContract: string;
  depositAmount: string | number;
  deadline: string;
  minParticipants: number;
  maxParticipants: number;
  reviewPeriodSecs?: number;
  network?: CohortNetwork;
}) {
  const cfg = networkConfig(input.network);
  const expectedWasmHash: string = COHORTA_ESCROW_WASM_HASH;
  if (!expectedWasmHash || expectedWasmHash === "pending-ci-build") {
    throw new Error("The verified escrow build is still being prepared. Try again after the next deployment.");
  }
  const wasmResponse = await fetch("/wasm/cohorta_escrow.wasm", { cache: "force-cache" });
  if (!wasmResponse.ok) throw new Error("The verified escrow WASM is not available yet.");
  const wasm = new Uint8Array(await wasmResponse.arrayBuffer());
  const digest = await crypto.subtle.digest("SHA-256", wasm);
  const wasmHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (wasmHash !== expectedWasmHash) {
    throw new Error("The downloaded escrow build does not match the verified build hash.");
  }

  const expectedUsdcContract = new Asset("USDC", cfg.usdcIssuer).contractId(cfg.passphrase);
  if (input.tokenContract !== expectedUsdcContract) {
    throw new Error(`The configured USDC contract does not match the verified ${cfg.label} USDC asset.`);
  }
  const server = new rpc.Server(cfg.rpcUrl);
  let wasmUploaded = true;
  try {
    await server.getContractWasmByHash(wasmHash);
  } catch {
    wasmUploaded = false;
  }

  if (!wasmUploaded) {
    const upload = await AssembledTransaction.buildWithOp(
      Operation.uploadContractWasm({ wasm }),
      {
        contractId: NULL_ACCOUNT,
        method: "upload_contract_wasm",
        args: [],
        parseResultXdr: () => null,
        address: input.signer.address,
        rpcUrl: cfg.rpcUrl,
        networkPassphrase: cfg.passphrase,
        publicKey: input.signer.address,
        signTransaction: input.signer,
        timeoutInSeconds: 120,
      },
    );
    await upload.signAndSend();
  }

  const salt = crypto.getRandomValues(new Uint8Array(32));
  const deployment = await Client.deploy(
    {
      admin: new Address(input.signer.address),
      token_address: new Address(input.tokenContract),
      deposit_amount: BigInt(Math.round(Number(input.depositAmount) * 10_000_000)),
      deadline: BigInt(Math.floor(new Date(input.deadline).getTime() / 1000)),
      review_period_secs: BigInt(input.reviewPeriodSecs ?? 86400),
      min_participants: input.minParticipants,
      max_participants: input.maxParticipants,
    },
    {
      wasmHash,
      address: input.signer.address,
      salt,
      rpcUrl: cfg.rpcUrl,
      networkPassphrase: cfg.passphrase,
      publicKey: input.signer.address,
      signTransaction: input.signer,
      timeoutInSeconds: 120,
    },
  );
  const sent = await deployment.signAndSend();
  const deployedClient = sent.result as Client;
  return {
    contractId: deployedClient.options.contractId,
    txHash: transactionHash(sent),
  };
}

export async function depositIntoEscrow(contractId: string, signer: WalletSigner, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const client = await Client.from({
    contractId,
    rpcUrl: cfg.rpcUrl,
    networkPassphrase: cfg.passphrase,
    publicKey: signer.address,
    signTransaction: signer,
  });
  const transaction = await Client.invoke(client, "deposit", {
    participant: new Address(signer.address),
  });
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}

export async function registerMembersEscrow(contractId: string, signer: WalletSigner, members: string[], network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const client = await Client.from({
    contractId,
    rpcUrl: cfg.rpcUrl,
    networkPassphrase: cfg.passphrase,
    publicKey: signer.address,
    signTransaction: signer,
  });
  const transaction = await Client.invoke(client, "register_members", {
    admin: new Address(signer.address),
    members: members.map(member => new Address(member)),
  });
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}

export async function submitCompletion(contractId: string, signer: WalletSigner, round: number, evidenceHashHex: string, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  if (!/^[0-9a-f]{64}$/i.test(evidenceHashHex)) throw new Error("Evidence hash is invalid.");
  const evidenceHash = Uint8Array.from(evidenceHashHex.match(/.{2}/g)!.map(byte => parseInt(byte, 16)));
  const client = await Client.from({ contractId, rpcUrl: cfg.rpcUrl, networkPassphrase: cfg.passphrase, publicKey: signer.address, signTransaction: signer });
  const transaction = await Client.invoke(client, "submit_completion", { participant: new Address(signer.address), round, evidence_hash: evidenceHash });
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}

export async function voteOnCompletion(contractId: string, signer: WalletSigner, participant: string, approved: boolean, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const client = await Client.from({ contractId, rpcUrl: cfg.rpcUrl, networkPassphrase: cfg.passphrase, publicKey: signer.address, signTransaction: signer });
  const transaction = await Client.invoke(client, "vote_completion", {
    reviewer: new Address(signer.address), participant: new Address(participant), approved,
  });
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}

export async function settleEscrow(contractId: string, signer: WalletSigner, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const client = await Client.from({ contractId, rpcUrl: cfg.rpcUrl, networkPassphrase: cfg.passphrase, publicKey: signer.address, signTransaction: signer });
  const transaction = await Client.invoke(client, "settle", {});
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}

export async function cancelEscrow(contractId: string, signer: WalletSigner, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const client = await Client.from({
    contractId,
    rpcUrl: cfg.rpcUrl,
    networkPassphrase: cfg.passphrase,
    publicKey: signer.address,
    signTransaction: signer,
  });
  const transaction = await Client.invoke(client, "cancel", {
    admin: new Address(signer.address),
  });
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}

export async function emergencyRefundEscrow(contractId: string, signer: WalletSigner, network: CohortNetwork = "testnet") {
  const cfg = networkConfig(network);
  const client = await Client.from({
    contractId,
    rpcUrl: cfg.rpcUrl,
    networkPassphrase: cfg.passphrase,
    publicKey: signer.address,
    signTransaction: signer,
  });
  const transaction = await Client.invoke(client, "emergency_refund", {
    caller: new Address(signer.address),
  });
  const sent = await transaction.signAndSend();
  unwrapContractResult(sent.result);
  return transactionHash(sent);
}
