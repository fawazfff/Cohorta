"use client";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet, getWalletSigner } from "./WalletProvider";
import WalletButton from "./WalletButton";
import InviteManager from "./InviteManager";
import { explorerContractUrl, explorerTxUrl, networkConfig, parseNetwork } from "@/lib/networks";

type Detail = {
  id: string; title: string; description: string; deadline: string; deposit_amount: string;
  max_participants: number; min_participants: number; visibility: string; verification_method: string;
  review_period_hours: number; review_period_secs?: number; template?: string; duration_days?: number; grace_days?: number;
  daily_checkins?: boolean; is_demo?: boolean; status: string; invite_code: string | null; member_count: number; funded_count: number;
  joined: boolean; creator_id: string; contract_id: string | null; contract_deploy_tx_hash: string | null;
  settlement_tx_hash: string | null; token_contract: string; network?: string;
};
type Member = {
  id: string; user_id: string; wallet_address: string | null; display_name: string; role: string; deposit_status: string;
  deposit_tx_hash: string | null; completion_status: string; appeal_used: boolean;
};
type Evidence = {
  id: string; submitter_id: string; submitter_wallet_address: string; display_name: string; evidence_url: string; note: string | null;
  review_status: string; approvals: number; rejections: number; reviewed_by_me: boolean; submitted_at: string;
};
type CurrentUser = { id: string; address: string };
type Checkin = { id: string; member_id: string; checkin_date: string; proof_code: string; evidence_url: string; note: string | null; display_name: string };
type CheckinSummary = { checkin_date: string; verification_status: string | null; display_name: string };
type Payout = { payout_type: string; amount: string; status: string };

export default function CommitmentDetailClient({ id, inviteCode }: { id: string; inviteCode?: string }) {
  const { address, authenticated, connect, connecting } = useWallet();
  const [item, setItem] = useState<Detail | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [checkinSummary, setCheckinSummary] = useState<CheckinSummary[]>([]);
  const [todayProofCode, setTodayProofCode] = useState<string | null>(null);
  const [checkinUrl, setCheckinUrl] = useState("");
  const [checkinNote, setCheckinNote] = useState("");
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [registered, setRegistered] = useState(false);
  const [registeredCount, setRegisteredCount] = useState(0);
  const [registrationTxHash, setRegistrationTxHash] = useState<string | null>(null);
  const [pendingContract, setPendingContract] = useState<{ contractId: string; txHash: string } | null>(null);
  const [pendingDepositHash, setPendingDepositHash] = useState<string | null>(null);
  const [pendingSettlementHash, setPendingSettlementHash] = useState<string | null>(null);
  const [pendingCancelHash, setPendingCancelHash] = useState<string | null>(null);
  const [pendingEmergencyRefundHash, setPendingEmergencyRefundHash] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceNote, setEvidenceNote] = useState("");
  const detailUrl = "/api/commitments/" + id + (inviteCode ? "?code=" + encodeURIComponent(inviteCode) : "");
  const groupNetwork = parseNetwork(item?.network); const cfg = networkConfig(groupNetwork); const usdcLabel = groupNetwork === "mainnet" ? "USDC" : "test USDC";
  const pendingStorageKey = "cohorta:pending:" + id + ":" + (address ?? "wallet");

  function persistPending(kind: "contract" | "deposit" | "settlement" | "cancel" | "emergencyRefund", value: unknown) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(pendingStorageKey) || "{}") as Record<string, unknown>;
      saved[kind] = value;
      window.localStorage.setItem(pendingStorageKey, JSON.stringify(saved));
    } catch {
      // The in-memory state still allows the current session to continue.
    }
    fetch("/api/commitments/" + id + "/pending-tx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, value }) }).catch(() => undefined);
  }

  function clearPending(kind: "contract" | "deposit" | "settlement" | "cancel" | "emergencyRefund") {
    try {
      const saved = JSON.parse(window.localStorage.getItem(pendingStorageKey) || "{}") as Record<string, unknown>;
      delete saved[kind];
      if (Object.keys(saved).length) window.localStorage.setItem(pendingStorageKey, JSON.stringify(saved));
      else window.localStorage.removeItem(pendingStorageKey);
    } catch {
      // A storage failure must not block a confirmed on-chain transaction.
    }
  }

  useEffect(() => {
    if (!address) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(pendingStorageKey) || "{}") as Record<string, unknown>;
      if (saved.contract && typeof saved.contract === "object") {
        const value = saved.contract as { contractId?: unknown; txHash?: unknown };
        if (typeof value.contractId === "string" && typeof value.txHash === "string") {
          setPendingContract({ contractId: value.contractId, txHash: value.txHash });
        }
      }
      if (typeof saved.deposit === "string" && /^[0-9a-f]{64}$/i.test(saved.deposit)) setPendingDepositHash(saved.deposit);
      if (typeof saved.settlement === "string" && /^[0-9a-f]{64}$/i.test(saved.settlement)) setPendingSettlementHash(saved.settlement);
      if (typeof saved.cancel === "string" && /^[0-9a-f]{64}$/i.test(saved.cancel)) setPendingCancelHash(saved.cancel);
      if (typeof saved.emergencyRefund === "string" && /^[0-9a-f]{64}$/i.test(saved.emergencyRefund)) setPendingEmergencyRefundHash(saved.emergencyRefund);
    } catch {
      // Ignore malformed local recovery data and let the normal flow continue.
    }
    // Cross-browser recovery: hashes recorded server-side for this wallet.
    fetch("/api/commitments/" + id + "/pending-tx", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const saved = data?.pending ?? {};
        if (saved.contract && typeof saved.contract === "object") {
          const v = saved.contract as { contractId?: unknown; txHash?: unknown };
          if (typeof v.contractId === "string" && typeof v.txHash === "string") setPendingContract({ contractId: v.contractId, txHash: v.txHash });
        }
        if (typeof saved.deposit === "string" && /^[0-9a-f]{64}$/i.test(saved.deposit)) setPendingDepositHash(saved.deposit);
        if (typeof saved.settlement === "string" && /^[0-9a-f]{64}$/i.test(saved.settlement)) setPendingSettlementHash(saved.settlement);
        if (typeof saved.cancel === "string" && /^[0-9a-f]{64}$/i.test(saved.cancel)) setPendingCancelHash(saved.cancel);
        if (typeof saved.emergencyRefund === "string" && /^[0-9a-f]{64}$/i.test(saved.emergencyRefund)) setPendingEmergencyRefundHash(saved.emergencyRefund);
      }).catch(() => undefined);
  }, [pendingStorageKey, address, id]);

  const refresh = useCallback(async () => {
    const response = await fetch(detailUrl, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load commitment.");
    setItem(data.commitment);
    setMembers(data.members ?? []);
    setEvidence(data.evidence ?? []);
    setCheckins(data.checkins ?? []); setCheckinSummary(data.checkinSummary ?? []);
    setTodayProofCode(data.todayProofCode ?? null);
    setPayouts(data.payouts ?? []);
    setRegistered(data.registrationStatus === true);
    setRegisteredCount(Number(data.registeredCount ?? 0));
    setCurrentUser(data.currentUser ?? null);
  }, [detailUrl]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(detailUrl, { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load commitment.");
        if (!active) return;
        setItem(data.commitment);
        setMembers(data.members ?? []);
        setEvidence(data.evidence ?? []);
        setCheckins(data.checkins ?? []); setCheckinSummary(data.checkinSummary ?? []);
        setTodayProofCode(data.todayProofCode ?? null);
        setPayouts(data.payouts ?? []);
        setRegistered(data.registrationStatus === true);
        setRegisteredCount(Number(data.registeredCount ?? 0));
        setCurrentUser(data.currentUser ?? null);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Could not load commitment."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [detailUrl, authenticated]);

  const myMember = useMemo(
    () => currentUser ? members.find(member => member.user_id === currentUser.id) ?? null : null,
    [currentUser, members],
  );
  const isCreator = Boolean(currentUser && item && currentUser.id === item.creator_id);
  const deadlineTime = item ? new Date(item.deadline).getTime() : 0;
  const reviewEndsAt = item ? deadlineTime + Number(item.review_period_secs ?? item.review_period_hours * 3600) * 1000 : 0;
  const reviewOpen = Date.now() >= deadlineTime && Date.now() <= reviewEndsAt;
  const settlementOpen = Date.now() >= reviewEndsAt;
  const settled = Boolean(item?.settlement_tx_hash || item?.status === "completed" || item?.status === "refunded" || item?.status === "cancelled");
  const canReview = Boolean(myMember?.deposit_status === "confirmed");
  const eligibleReviewers = item ? Math.max(0, item.funded_count - 1) : 0;
  const myCheckinCount = myMember ? checkins.filter(checkin => checkin.member_id === myMember.id).length : 0;
  const requiredCheckinCount = item ? Math.max(1, Number(item.duration_days ?? 7) - Number(item.grace_days ?? 1)) : 0;
  const dailySliceAmount = item ? Number(item.deposit_amount) / Math.max(1, Number(item.duration_days ?? 7)) : 0;
  const myPayoutTotal = payouts.reduce((sum, payout) => sum + Number(payout.amount), 0);

  async function join() {
    if (!authenticated) { await connect(); return; }
    setBusy("join"); setError(""); setMessage("");
    try {
      const response = await fetch("/api/commitments/" + id + "/join", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not join.");
      setMessage(data.message || "You joined this group.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not join."); }
    finally { setBusy(""); }
  }

  async function registerContract(deployed: { contractId: string; txHash: string }) {
    const response = await fetch("/api/commitments/" + id + "/contract", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(deployed),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not register the escrow contract.");
    setPendingContract(null);
    clearPending("contract");
    setMessage(`Escrow deployed and verified on ${cfg.label}.`);
    await refresh();
  }

  async function retryContractRegistration() {
    if (!pendingContract) return;
    setBusy("verify-contract"); setError("");
    try { await registerContract(pendingContract); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not verify the existing deployment."); }
    finally { setBusy(""); }
  }

  async function deployEscrow() {
    if (!address || !item) return;
    setBusy("deploy"); setError(""); setMessage("Preparing the verified Cohorta escrow. Your wallet will ask you to approve transactions on the group network.");
    try {
      const { deployCommitmentEscrow } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const deployed = await deployCommitmentEscrow({
        signer,
        tokenContract: item.token_contract,
        depositAmount: item.deposit_amount,
        deadline: item.deadline,
        minParticipants: item.min_participants,
        maxParticipants: item.max_participants,
        reviewPeriodSecs: item.review_period_secs ?? item.review_period_hours * 3600, network: groupNetwork,
      });
      setPendingContract(deployed);
      persistPending("contract", deployed);
      await registerContract(deployed);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Escrow deployment failed.");
      setMessage("");
    } finally { setBusy(""); }
  }

  async function confirmDeposit(txHash: string) {
    const response = await fetch("/api/commitments/" + id + "/deposit/confirm", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Deposit could not be confirmed.");
    setPendingDepositHash(null);
    clearPending("deposit");
    setMessage(`Deposit confirmed on ${cfg.label}.`);
    await refresh();
  }

  async function deposit() {
    if (!address || !item?.contract_id) return;
    setBusy("deposit"); setError(""); setMessage("");
    try {
      if (pendingDepositHash) {
        await confirmDeposit(pendingDepositHash);
        return;
      }
      if (registeredCount < item.min_participants) throw new Error("The minimum group size has not been registered yet.");
      if (!registered) throw new Error("The organiser has not registered your wallet yet.");
      const { ensureUsdcTrustline, depositIntoEscrow } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const trustline = await ensureUsdcTrustline(address, signer, groupNetwork);
      if (trustline.created) {
        setMessage(groupNetwork==="testnet" ? "USDC trustline created. Get test USDC from the Circle faucet, or swap testnet XLM for USDC on the Testnet DEX link below, then tap Deposit again." : "USDC trustline created. Get USDC for this network, then return and deposit.");
        return;
      }
      if (trustline.balance < Number(item.deposit_amount)) {
        throw new Error("Your wallet has " + trustline.balance.toFixed(2) + " USDC. You need " + Number(item.deposit_amount).toFixed(2) + " USDC." + (groupNetwork==="testnet" ? " Use the Circle faucet or swap testnet XLM on the Testnet DEX link below, then try again." : " Get USDC for this network, then try again."));
      }
      const txHash = await depositIntoEscrow(item.contract_id, signer, groupNetwork);
      setPendingDepositHash(txHash);
      persistPending("deposit", txHash);
      await confirmDeposit(txHash);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Deposit failed.");
    } finally { setBusy(""); }
  }

  async function submitEvidence(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("evidence"); setError(""); setMessage("");
    try {
      const isAppeal = myMember?.completion_status === "rejected";
      if (!evidenceFile && !evidenceUrl.trim()) throw new Error("Add a file or an HTTPS evidence link.");
      if (evidenceFile && evidenceUrl.trim()) throw new Error("Choose either a file or a link, not both. The file would be used and the link ignored.");
      if (item?.daily_checkins && myCheckinCount < requiredCheckinCount) throw new Error(`You have ${myCheckinCount} of ${requiredCheckinCount} required daily check-ins. Evidence submitted now would be rejected, and its hash cannot be changed on-chain. Complete your check-ins first.`);
      if (!window.confirm("Evidence is locked on-chain once you approve in your wallet and cannot be changed. Submit this evidence?")) { setBusy(""); return; }
      let payload: { evidenceUrl?: string; objectKey?: string; note: string; appeal?: boolean; completionTxHash?: string; evidenceHash?: string } = { evidenceUrl: evidenceUrl.trim(), note: evidenceNote, appeal: isAppeal };
      let evidenceHash = "";
      if (evidenceFile) {
        if (evidenceFile.size > 20 * 1024 * 1024) throw new Error("Evidence files must be 20 MB or smaller.");
        const contentType = evidenceFile.type || "application/octet-stream";
        const prepared = await fetch("/api/commitments/" + id + "/evidence/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: evidenceFile.name, contentType, size: evidenceFile.size, appeal: isAppeal }),
        });
        const upload = await prepared.json();
        if (!prepared.ok) throw new Error(upload.error || "Could not prepare the upload.");
        const sent = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: evidenceFile });
        if (!sent.ok) throw new Error("The file upload failed. Please try again.");
        payload = { objectKey: upload.objectKey, note: evidenceNote, appeal: isAppeal };
        const digest = await crypto.subtle.digest("SHA-256", await evidenceFile.arrayBuffer());
        evidenceHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      } else {
        if (!currentUser) throw new Error("Connect your wallet first.");
        const encoded = new TextEncoder().encode(id + ":" + currentUser.id + ":" + evidenceUrl.trim() + ":" + evidenceNote);
        const digest = await crypto.subtle.digest("SHA-256", encoded);
        evidenceHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      }
      payload.evidenceHash = evidenceHash;
      if (!address || !item?.contract_id) throw new Error("The escrow must be deployed before you can register completion.");
      const { submitCompletion } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const completionTxHash = await submitCompletion(item.contract_id, signer, isAppeal ? 2 : 1, evidenceHash, groupNetwork);
      payload.completionTxHash = completionTxHash;
      const response = await fetch("/api/commitments/" + id + "/evidence", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit evidence.");
      setEvidenceUrl(""); setEvidenceFile(null); setEvidenceNote("");
      setMessage(isAppeal ? "Appeal submitted. Your group can review the new evidence before settlement." : "Evidence submitted. Your group can review it after the deadline.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit evidence."); }
    finally { setBusy(""); }
  }

  async function submitCheckin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("checkin"); setError(""); setMessage("");
    try {
      const response = await fetch("/api/commitments/" + id + "/checkins", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ evidenceUrl: checkinUrl.trim(), note: checkinNote }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save today's check-in.");
      setCheckinUrl(""); setCheckinNote("");
      setMessage("Daily check-in saved. You have " + data.checkinCount + " of " + data.requiredCheckins + " required check-ins.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save check-in."); }
    finally { setBusy(""); }
  }

  function downloadReminder() {
    if (!item) return;
    const stamp = (value: number) => new Date(value).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:cohorta-" + item.id + "@cohorta", "DTSTAMP:" + stamp(Date.now()), "DTSTART:" + stamp(deadlineTime), "DTEND:" + stamp(deadlineTime + 3600000), "SUMMARY:Cohorta deadline: " + item.title, "DESCRIPTION:Submit final evidence before the deadline, then review your group during the review window.", "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Cohorta deadline in 2 hours", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const link = document.createElement("a"); link.href = url; link.download = "cohorta-reminder.ics"; link.click();
    URL.revokeObjectURL(url);
  }

  async function review(submissionId: string, decision: "approve" | "reject") {
    if (!address || !item?.contract_id) return;
    setBusy("review-" + submissionId); setError(""); setMessage("");
    try {
      const entry = evidence.find(value => value.id === submissionId);
      if (!entry?.submitter_wallet_address) throw new Error("Could not identify the member being reviewed.");
      const { voteOnCompletion } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const pendingVoteKey = "cohorta:vote:" + id + ":" + submissionId + ":" + address + ":" + decision;
      let txHash = window.localStorage.getItem(pendingVoteKey) || "";
      if (!txHash) {
        txHash = await voteOnCompletion(item.contract_id, signer, entry.submitter_wallet_address, decision === "approve", groupNetwork);
        window.localStorage.setItem(pendingVoteKey, txHash);
      }
      const response = await fetch("/api/commitments/" + id + "/review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId, decision, txHash }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Your vote was sent on-chain but could not be synced. Retry the same vote.");
      window.localStorage.removeItem(pendingVoteKey);
      setMessage(data.finalized
        ? "Your vote is recorded on Stellar. The submission is " + data.result + "."
        : "Your vote is recorded on Stellar. " + data.totalReviews + " of " + data.eligibleReviewers + " eligible peer votes have been cast.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record review."); }
    finally { setBusy(""); }
  }

  async function registerGroupWallets() {
    if (!address || !item?.contract_id) return;
    setBusy("register"); setError(""); setMessage("");
    try {
      const walletAddresses = members.map(member => member.wallet_address).filter((value): value is string => Boolean(value));
      if (walletAddresses.length < 2) throw new Error("Invite at least one other member before registering the group.");
      const { registerMembersEscrow } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const txHash = await registerMembersEscrow(item.contract_id, signer, walletAddresses, groupNetwork);
      setRegistrationTxHash(txHash);
      const remaining = Math.max(0, item.min_participants - walletAddresses.length);
      setMessage(remaining === 0
        ? "Minimum group size registered. Members can now deposit."
        : walletAddresses.length + " wallets registered. Invite " + remaining + " more before deposits open.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not register joined wallets.");
    } finally { setBusy(""); }
  }

  async function confirmSettlement(txHash: string) {
    const response = await fetch("/api/commitments/" + id + "/settlement/confirm", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Settlement could not be confirmed.");
    setPendingSettlementHash(null);
    setPendingCancelHash(null);
    setPendingEmergencyRefundHash(null);
    clearPending("settlement");
    clearPending("cancel");
    clearPending("emergencyRefund");
    setMessage(data.refunded ? "The pool was refunded according to the group rules." : "The pool was settled. Successful members received their deposits and reward shares.");
    await refresh();
  }

  async function settle() {
    if (!address || !item?.contract_id) return;
    setBusy("settle"); setError(""); setMessage("Preparing the final result.");
    try {
      if (pendingSettlementHash) {
        await confirmSettlement(pendingSettlementHash);
        return;
      }
      const prepareResponse = await fetch("/api/commitments/" + id + "/settlement/prepare", { cache: "no-store" });
      const prepared = await prepareResponse.json();
      if (!prepareResponse.ok) throw new Error(prepared.error || "Could not prepare settlement.");
      if (prepared.willRefund) {
        const reason = prepared.refundReason === "minimum_not_met"
            ? "The minimum group size was not reached. Settling will refund all deposits."
            : "No member has been approved. Settling will refund all deposits.";
        if (!window.confirm(reason + " Continue?")) {
          setMessage("");
          return;
        }
      }
      const { settleEscrow } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const txHash = await settleEscrow(item.contract_id, signer, groupNetwork);
      setPendingSettlementHash(txHash);
      persistPending("settlement", txHash);
      await confirmSettlement(txHash);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Settlement failed."); setMessage(""); }
    finally { setBusy(""); }
  }

  async function emergencyRefundCommitment() {
    if (!address || !item?.contract_id) return;
    setBusy("emergency-refund"); setError(""); setMessage("");
    try {
      if (pendingEmergencyRefundHash) {
        await confirmSettlement(pendingEmergencyRefundHash);
        return;
      }
      if (!window.confirm("The organiser has not settled this commitment. Trigger a full refund for every deposited member?")) return;
      const { emergencyRefundEscrow } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const txHash = await emergencyRefundEscrow(item.contract_id, signer, groupNetwork);
      setPendingEmergencyRefundHash(txHash);
      persistPending("emergencyRefund", txHash);
      await confirmSettlement(txHash);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not trigger the emergency refund.");
      setMessage("");
    } finally { setBusy(""); }
  }

  async function cancelCommitment() {
    if (!address || !item?.contract_id) return;
    setBusy("cancel"); setError(""); setMessage("");
    try {
      if (pendingCancelHash) {
        await confirmSettlement(pendingCancelHash);
        return;
      }
      if (!window.confirm("Cancel this commitment? Every deposited member will receive their full deposit back. This cannot be undone.")) return;
      const { cancelEscrow } = await import("@/lib/stellar-actions");
      const signer = await getWalletSigner(address, groupNetwork);
      const txHash = await cancelEscrow(item.contract_id, signer, groupNetwork);
      setPendingCancelHash(txHash);
      persistPending("cancel", txHash);
      await confirmSettlement(txHash);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not cancel this commitment.");
      setMessage("");
    } finally { setBusy(""); }
  }

  async function removeMember(member: Member) {
    const self = currentUser?.id === member.user_id;
    if (!window.confirm(self ? "Leave this group? Your place will be freed. You have not deposited yet." : "Remove this pending member? Their place will be freed.")) return;
    setBusy("remove-" + member.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/commitments/" + id + "/members", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: member.user_id }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not update membership.");
      setMessage(self ? "You left the group." : "Pending member removed.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update membership."); }
    finally { setBusy(""); }
  }

  async function copyInvite() {
    if (!item) return;
    if (item.visibility === "invite_only") { setMessage("This is a private group. Create personal links in the invitation section below."); return; }
    const url = window.location.origin + "/join/" + item.invite_code;
    try { await navigator.clipboard.writeText(url); setMessage("Invitation link copied."); }
    catch { setMessage(url); }
  }

  if (loading) return <main className="page-shell"><div className="loading-state">Loading commitment…</div></main>;
  if (!item) return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><b>cohorta</b></Link><Link href="/explore">Explore groups</Link></header><section className="form-page-intro"><h1>Commitment not found.</h1><p role="alert">{error || "This link may be private, expired or wrong. Ask the organiser for a fresh invite link."}</p></section></main>;

  return <main className="page-shell">
    <header className="page-header"><Link className="app-brand" href="/"><Image src="/cohorta-mark.svg" alt="" width={32} height={32} className="brand-logo"/><b>cohorta</b></Link><div><span className="testnet-tag"><i/> {groupNetwork.toUpperCase()}</span><Link href="/dashboard">Workspace </Link><WalletButton/></div></header>
    <div className="detail-page">{typeof window!=="undefined"&&new URLSearchParams(window.location.search).get("created")==="1"&&<p className="workspace-notice" role="status"><b>Commitment created.</b> Next: deploy the escrow below, then share the invite link so members can join and deposit.</p>}
      <Link className="back-link" href="/explore"> Back to explore</Link>
      <div className="detail-heading"><div><span className="detail-id">GROUP COMMITMENT · {item.status.toUpperCase()}</span><h1>{item.title}</h1><p>{item.description}</p></div><span className={"commit-status " + item.status}>{item.status}</span></div>
      <section className="commitment-agreement">
        <div className="agreement-heading"><span className="micro-label">THE COMMITMENT AGREEMENT</span><h2>What everyone is signing up to</h2></div>
        <div className="agreement-points">
          <div><b>1. Do the work</b><span>Complete the agreed goal above by the deadline.</span></div>
          <div><b>2. Submit evidence</b><span>Every deposited member records their completion in this room.</span></div>
          <div><b>3. Vote as a group</b><span>Every other deposited member can vote until review closes. The majority of votes cast decides.</span></div>
          <div><b>4. Share the outcome</b><span>Approved members get their deposits back and split failed members&apos; deposits equally through the escrow contract.</span></div>
        </div>
        <div className="agreement-footnote">If nobody votes on a submitted result, only that member is refunded — refusing to review cannot force a whole-group refund. Members who never submit evidence are unsuccessful. After review, any deposited member can trigger distribution.</div>
      </section>
      <div className="detail-grid">
        <section className="detail-main-card">
          <div className="detail-card-head"><div><span className="micro-label">POOL SO FAR · MAX {(Number(item.deposit_amount)*item.max_participants).toFixed(2)} USDC</span><h2>{(Number(item.deposit_amount)*item.funded_count).toFixed(2)} <small>USDC</small></h2></div></div>
          <div className="pool-track detail-track">{Array.from({length:item.max_participants}).map((_,i)=><i key={i} className={i<item.member_count?"":"empty"}/>)}</div>
          <div className="detail-meta"><span>{item.member_count} of {item.max_participants} members</span><span>{item.funded_count} deposits confirmed</span></div>
          <div className="detail-separator"/>
          <div className="detail-info-row"><span>Deposit per person</span><b>{Number(item.deposit_amount).toFixed(2)} USDC</b></div>
          <div className="detail-info-row"><span>Minimum group size</span><b>{item.min_participants} people</b></div>
          <div className="detail-info-row"><span>Deadline</span><b>{new Date(item.deadline).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})} ({Intl.DateTimeFormat().resolvedOptions().timeZone})</b></div>
          <div className="detail-info-row"><span>Review period</span><b>{item.review_period_secs && item.review_period_secs < 3600 ? Math.round(item.review_period_secs / 60) + " minutes" : Math.round(Number(item.review_period_secs ?? item.review_period_hours * 3600) / 3600) + " hours"}</b></div>
          <div className="detail-info-row"><span>Daily plan</span><b>{item.daily_checkins ? Number(item.duration_days ?? 7) + " days · " + Number(item.grace_days ?? 1) + " grace · " + dailySliceAmount.toFixed(2) + " " + usdcLabel + " stake, all-or-nothing" : "Final evidence only"}</b></div>
          <div className="detail-info-row"><span>Visibility</span><b>{item.visibility === "public" ? "Public" : item.visibility === "link" ? "Link only" : "Invite only"}</b></div>
          <div className="detail-info-row"><span>Outcome example</span><b>If {Math.max(1, item.max_participants - 1)} of {item.max_participants} succeed, each gets {(Number(item.deposit_amount) + Number(item.deposit_amount) / Math.max(1, item.max_participants - 1)).toFixed(2)} USDC</b></div>
          <div className="detail-info-row"><span>Verification</span><b>{item.verification_method === "organizer" ? "Organiser approval" : "Evidence + peer review"}</b></div>
          <div className="detail-info-row"><span>Network</span><b>{cfg.label} <span className={"network-badge "+groupNetwork}>{groupNetwork.toUpperCase()}</span></b></div>{groupNetwork==="mainnet"&&<p className="mainnet-warning" role="alert"><strong>Real money group.</strong> Deposits are real USDC on Stellar Mainnet. The contract is unaudited.</p>}
          {item.contract_id ? <div className="contract-status"><span className="micro-label">ESCROW CONTRACT VERIFIED</span><a href={explorerContractUrl(groupNetwork, item.contract_id)} target="_blank" rel="noreferrer">{item.contract_id.slice(0,8)}…{item.contract_id.slice(-6)} </a>{item.contract_deploy_tx_hash&&<small><a href={explorerTxUrl(groupNetwork, item.contract_deploy_tx_hash)} target="_blank" rel="noreferrer">Deployment transaction </a></small>}</div> : <div className="truth-strip"><strong>Escrow not deployed.</strong><span>Deposits remain disabled until the organiser deploys the verified Cohorta contract.</span></div>}
          {item.settlement_tx_hash&&<div className="contract-status"><span className="micro-label">SETTLEMENT CONFIRMED</span><a href={explorerTxUrl(groupNetwork, item.settlement_tx_hash)} target="_blank" rel="noreferrer">View settlement transaction </a></div>}
        </section>
        <aside className="detail-side-card">
          <span className="micro-label">YOUR NEXT STEP</span>
          {!myMember ? (item.status!=="open"||Date.now()>deadlineTime||item.member_count>=item.max_participants ? <><h3>Joining is closed.</h3><p>{item.member_count>=item.max_participants?"This group is full.":Date.now()>deadlineTime?"The deadline has passed, so new members cannot join.":"This group is no longer open to new members."} You can still read the agreement and results here.</p></> : <><h3>Join this commitment.</h3><p>Read the goal, deadline, deposit and verification method before joining. Joining saves your place; you deposit {Number(item.deposit_amount).toFixed(2)} {usdcLabel} from your own wallet once escrow is ready.</p><button className="primary-wide" disabled={busy==="join"||connecting} onClick={join}>{busy==="join"?"Joining…":connecting?"Connecting wallet…":authenticated?"Join group ":"Connect wallet to join "}</button></>) :
          <><h3>{settled?"This commitment is settled.":"You're in this group."}</h3><p>{item.status==="refunded"?"Your deposit was refunded.":item.status==="completed"&&myMember!.deposit_status==="forfeited"?"Your deposit was forfeited under the agreed rules.":item.status==="completed"&&myMember!.completion_status==="approved"?"Your deposit and reward share were settled.":myMember!.deposit_status==="confirmed"?"Your deposit is confirmed on "+cfg.label+".":myMember!.deposit_status==="pending"?"Your place is saved. Complete the deposit when escrow is ready.":"Your deposit status: "+myMember!.deposit_status+"."}</p>
          {myMember!.deposit_status==="pending"&&item.contract_id&&registered&&registeredCount>=item.min_participants&&!settled&&<button className="primary-wide" disabled={busy==="deposit"} onClick={deposit}>{busy==="deposit"?"Preparing deposit…":pendingDepositHash?"Confirm pending deposit ":"Deposit "+Number(item.deposit_amount).toFixed(2)+" USDC "}</button>}
          {myMember!.deposit_status==="pending"&&!item.contract_id&&!settled&&<p className="muted-note">Waiting for the organiser to deploy escrow.</p>}
          {myMember!.deposit_status==="pending"&&item.contract_id&&registeredCount<item.min_participants&&!settled&&<p className="muted-note">Deposits open when at least {item.min_participants} people are registered. Current group: {registeredCount}.</p>}
          {myMember!.deposit_status==="pending"&&item.contract_id&&!registered&&registeredCount>=item.min_participants&&!isCreator&&!settled&&<p className="muted-note">Waiting for the organiser to register your wallet on the escrow contract.</p>}
          {myMember!.deposit_status==="pending"&&item.contract_id&&!registered&&registeredCount>=item.min_participants&&isCreator&&!settled&&<p className="muted-note">Register joined wallets before members can deposit.</p>}
          {myMember!.deposit_status==="confirmed"&&!settled&&Date.now()<=deadlineTime&&<form className="evidence-form" onSubmit={submitEvidence}><label>Upload evidence file<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf" onChange={e=>setEvidenceFile(e.target.files?.[0]??null)}/></label><p className="muted-note">JPG, PNG, WebP, MP4 or PDF, up to 20 MB.</p><label>Or paste an evidence link<input type="url" value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)} placeholder="https://…"/></label><label>Short note<textarea value={evidenceNote} onChange={e=>setEvidenceNote(e.target.value)} maxLength={500} placeholder="What does this show?"/></label><button className="primary-wide" disabled={busy==="evidence"}>{busy==="evidence"?"Uploading and submitting…":"Submit evidence "}</button></form>}
          {myMember!.deposit_status==="confirmed"&&item.daily_checkins&&!settled&&Date.now()<=deadlineTime&&<form className="evidence-form" onSubmit={submitCheckin}><h3>Today&apos;s check-in</h3><p className="muted-note">You have {myCheckinCount} of {requiredCheckinCount} required check-ins. Include today&apos;s proof code <b>{todayProofCode}</b> in your photo/video and note.</p><label>Proof link<input type="url" required value={checkinUrl} onChange={e=>setCheckinUrl(e.target.value)} placeholder="https://…"/></label><label>Note with proof code<textarea required value={checkinNote} onChange={e=>setCheckinNote(e.target.value)} maxLength={500} placeholder={"What did you do today? Code: " + (todayProofCode ?? "")}/></label><button className="primary-wide" disabled={busy==="checkin"}>{busy==="checkin"?"Saving check-in…":"Save today's check-in"}</button></form>}
          {myMember!.deposit_status==="confirmed"&&myMember!.completion_status==="rejected"&&!myMember!.appeal_used&&reviewOpen&&!settled&&<form className="evidence-form" onSubmit={submitEvidence}><p className="muted-note">You can appeal this rejection once before the review window closes. Add new evidence or an updated explanation.</p><label>Upload appeal file<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf" onChange={e=>setEvidenceFile(e.target.files?.[0]??null)}/></label><p className="muted-note">JPG, PNG, WebP, MP4 or PDF, up to 20 MB.</p><label>Or paste an evidence link<input type="url" value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)} placeholder="https://…"/></label><label>Appeal note<textarea value={evidenceNote} onChange={e=>setEvidenceNote(e.target.value)} maxLength={500} placeholder="Explain what should be reconsidered."/></label><button className="primary-wide" disabled={busy==="evidence"}>{busy==="evidence"?"Uploading appeal…":"Submit appeal"}</button></form>}
          {myMember!.completion_status==="submitted"&&<p className="muted-note">Evidence submitted. It will be reviewed after the deadline.</p>}
          {myMember!.completion_status==="approved"&&<p className="success-note">Your completion was approved.</p>}
          {myMember!.completion_status==="rejected"&&<p className="muted-note">{myMember!.appeal_used?"Your appeal was reviewed and rejected. No further appeals are available.":"Your completion was not approved. You may appeal once during the review window."}</p>}
          {item.visibility === "link" && isCreator && <button className="secondary-wide" onClick={copyInvite}>Copy invite link </button>}
          <button className="secondary-wide" onClick={downloadReminder}>Add deadline reminder (.ics)</button>
          </>}
          {isCreator&&!item.contract_id&&!settled&&<button className="primary-wide deploy-button" disabled={busy==="deploy"} onClick={deployEscrow}>{busy==="deploy"?"Deploying escrow…":"Deploy escrow "}</button>}
          {pendingContract&&!item.contract_id&&<button className="secondary-wide" disabled={busy==="verify-contract"} onClick={retryContractRegistration}>{busy==="verify-contract"?"Verifying…":"Verify existing deployment"}</button>}
          {groupNetwork==="testnet"&&isCreator&&!item.contract_id&&!settled&&<div className="faucet-links"><a href={"https://friendbot.stellar.org/?addr="+encodeURIComponent(address||"")} target="_blank" rel="noreferrer">Fund organiser wallet with testnet XLM </a></div>}
          {isCreator&&item.contract_id&&!settled&&members.length>1&&<><button className="secondary-wide" disabled={busy==="register"} onClick={registerGroupWallets}>{busy==="register"?"Registering group wallets…":"Register joined wallets ("+registeredCount+"/"+members.length+") "}</button><p className="settlement-hint">Register again whenever a new person joins. Existing registrations are skipped.</p></>}
          {myMember?.deposit_status==="confirmed"&&item.contract_id&&!settled&&!pendingCancelHash&&!pendingEmergencyRefundHash&&settlementOpen&&<button className="primary-wide settle-button" disabled={busy==="settle"} onClick={settle}>{busy==="settle"?"Distributing…":pendingSettlementHash?"Confirm distribution ":"Distribute pool "}</button>}
          {isCreator&&item.contract_id&&!settled&&(pendingCancelHash!==null||Date.now()<deadlineTime)&&<button className="secondary-wide" disabled={busy==="cancel"} onClick={cancelCommitment}>{busy==="cancel"?"Cancelling…":pendingCancelHash?"Confirm pending cancellation ":"Cancel commitment and refund deposits"}</button>}
          {myMember?.deposit_status==="confirmed"&&item.contract_id&&!settled&&(pendingEmergencyRefundHash!==null||Date.now()>=reviewEndsAt+7*24*60*60*1000)&&<button className="secondary-wide" disabled={busy==="emergency-refund"} onClick={emergencyRefundCommitment}>{busy==="emergency-refund"?"Requesting refund…":pendingEmergencyRefundHash?"Confirm pending emergency refund ":"Refund everyone if organiser is inactive"}</button>}
          {registrationTxHash&&<div className="contract-status"><a href={explorerTxUrl(groupNetwork, registrationTxHash)} target="_blank" rel="noreferrer">Wallet registration receipt </a></div>}
          {groupNetwork==="testnet"&&item.contract_id&&myMember?.deposit_status==="pending"&&<div className="faucet-links"><a href={"https://friendbot.stellar.org/?addr="+encodeURIComponent(address||"")} target="_blank" rel="noreferrer">Get testnet XLM </a><a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">Get testnet USDC (Circle faucet) </a><a href="https://stellarterm.com/exchange/USDC-GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5/XLM-native/testnet" target="_blank" rel="noreferrer">Swap testnet XLM for USDC (DEX) </a></div>}
          {error&&<p className="wallet-gate-error">{error}</p>}{message&&<p className="workspace-notice">{message}</p>}
          <div className="safety-note"><span>⌑</span><p>Every participant connects their own wallet. Never share a secret key. All transactions are on {cfg.label}.{groupNetwork==="testnet"?" Test tokens have no real-world value.":" Deposits are real USDC."}</p></div>
        </aside>
      </div>
      {isCreator && item.visibility === "invite_only" && !settled && <InviteManager commitmentId={id} />}
      <section className="members-section"><span className="micro-label">THE GROUP</span><h2>People who joined</h2>{members.length===0?<p>No members yet.</p>:members.map(member=><div className="member-row" key={member.id}><span className="profile-avatar">{member.display_name.slice(0,1).toUpperCase()}</span><b>{member.display_name}</b><small>{member.role}</small><span>{item.status==="refunded"&&member.deposit_status==="refunded"?"Refunded":item.status==="completed"&&member.deposit_status==="forfeited"?"Forfeited":item.status==="completed"&&member.completion_status==="approved"?"Reward paid":member.deposit_status==="confirmed"?"Deposit confirmed":member.deposit_status==="pending"?"Awaiting deposit":member.deposit_status}</span>{member.deposit_tx_hash&&<a href={explorerTxUrl(groupNetwork, member.deposit_tx_hash)} target="_blank" rel="noreferrer">Receipt </a>}{member.deposit_status==="pending"&&member.role!=="organizer"&&!settled&&(currentUser?.id===member.user_id||isCreator)&&<button type="button" disabled={busy==="remove-"+member.id} onClick={()=>removeMember(member)}>{busy==="remove-"+member.id?"Removing…":currentUser?.id===member.user_id?"Leave group":"Remove"}</button>}</div>)}</section>
      {payouts.length>0&&<section className="payout-summary"><span className="micro-label">YOUR SETTLEMENT</span><h2>{myPayoutTotal.toFixed(2)} USDC received</h2>{payouts.map((payout,index)=><div className="detail-info-row" key={index}><span>{payout.payout_type==="refund"?"Deposit refunded":payout.payout_type==="deposit_return"?"Deposit returned":"Reward share"}</span><b>{Number(payout.amount).toFixed(2)} USDC</b></div>)}</section>}
      {checkins.length===0&&checkinSummary.length>0&&<section className="evidence-section"><span className="micro-label">DAILY PROOF</span><h2>Check-ins</h2><p className="muted-note">{checkinSummary.length} check-in{checkinSummary.length===1?"":"s"} so far. Evidence links are visible to deposited members.</p>{checkinSummary.slice(0,12).map((c,i)=><article className="evidence-card" key={i}><div className="evidence-card-head"><div><b>{c.display_name}</b><small>{c.checkin_date}{c.verification_status==="github_verified"?" · GitHub-verified":" · peer review"}</small></div></div></article>)}</section>}
      {checkins.length>0&&<section className="evidence-section"><span className="micro-label">DAILY PROOF</span><h2>Check-ins</h2>{checkins.map(checkin=><article className="evidence-card" key={checkin.id}><div className="evidence-card-head"><div><b>{checkin.display_name}</b><small>{checkin.checkin_date} · code {checkin.proof_code}</small></div></div><p>{checkin.note}</p><a href={checkin.evidence_url} target="_blank" rel="noreferrer">Open daily proof </a></article>)}</section>}
      {evidence.length>0&&<section className="evidence-section"><span className="micro-label">GROUP REVIEW</span><h2>Submitted evidence</h2><p className="review-policy">All {eligibleReviewers} eligible peers can vote until review closes. The majority of votes cast decides; zero votes refunds only that member. Votes are recorded on {cfg.label} and cannot be changed.</p>{evidence.map(entry=><article className="evidence-card" key={entry.id}><div className="evidence-card-head"><div><b>{entry.display_name}</b><small>{new Date(entry.submitted_at).toLocaleString()}</small></div><span className={"commit-status "+entry.review_status}>{entry.review_status}</span></div><p>{entry.note||"No note added."}</p><a href={entry.evidence_url} target="_blank" rel="noreferrer">Open evidence </a><div className="evidence-votes"><span>{entry.approvals} approve</span><span>{entry.rejections} reject</span><span>{entry.approvals + entry.rejections} / {eligibleReviewers} eligible votes cast</span></div>{reviewOpen&&canReview&&currentUser?.id!==entry.submitter_id&&entry.review_status==="pending"&&!entry.reviewed_by_me&&<div className="review-actions"><button disabled={busy==="review-"+entry.id} onClick={()=>review(entry.id,"approve")}>Approve</button><button disabled={busy==="review-"+entry.id} onClick={()=>review(entry.id,"reject")}>Reject</button></div>}</article>)}</section>}
      <p className="preview-disclaimer">{groupNetwork==="mainnet"?"Mainnet group: contract deployment, deposits and settlement move real USDC and cost real XLM fees.":"Testnet group: contract deployment, deposits and settlement are Testnet transactions with no real-world value."}</p>
    </div>
  </main>;
}
