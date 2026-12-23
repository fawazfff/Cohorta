"use client";

import { useCallback, useEffect, useState } from "react";

type Invite = { invite_code: string; invited_wallet_address: string | null; used_count: number; max_uses: number; expires_at: string | null };

export default function InviteManager({ commitmentId }: { commitmentId: string }) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [walletAddress, setWalletAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch("/api/commitments/" + commitmentId + "/invites", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load invitations.");
    setInvites(data.invites ?? []);
  }, [commitmentId]);

  useEffect(() => {
    refresh().catch(cause => setError(cause instanceof Error ? cause.message : "Could not load invitations.")).finally(() => setLoading(false));
  }, [refresh]);

  async function createInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/commitments/" + commitmentId + "/invites", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: walletAddress.trim() || undefined }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create invitation.");
      const url = window.location.origin + "/join/" + data.invite.invite_code;
      await refresh();
      try { await navigator.clipboard.writeText(url); setNotice("Personal invitation created and copied."); }
      catch { setNotice("Invitation created: " + url); }
      setWalletAddress("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create invitation."); }
    finally { setCreating(false); }
  }

  async function copy(code: string) {
    const url = window.location.origin + "/join/" + code;
    try { await navigator.clipboard.writeText(url); setNotice("Invitation link copied."); }
    catch { setNotice(url); }
  }

  return <section className="invite-manager">
    <div className="invite-manager-heading"><div><span className="micro-label">PRIVATE INVITATIONS</span><h2>Invite people individually</h2><p>Each link works once. You can optionally lock it to a specific Stellar wallet.</p></div></div>
    <form className="invite-create-form" onSubmit={createInvite}>
      <label>Recipient wallet (optional)<input value={walletAddress} onChange={event => setWalletAddress(event.target.value.toUpperCase())} placeholder="G... wallet address" spellCheck={false} autoCapitalize="off" /></label>
      <button className="primary-wide" disabled={creating}>{creating ? "Creating link…" : "Create personal invite ↗"}</button>
    </form>
    {error && <p className="wallet-gate-error">{error}</p>}
    {notice && <p className="workspace-notice">{notice}</p>}
    <div className="invite-list">
      {loading ? <p className="muted-note">Loading invitations…</p> : invites.length === 0 ? <p className="muted-note">No personal invitations yet.</p> : invites.map(invite => <div className="invite-row" key={invite.invite_code}>
        <div><b>{invite.invited_wallet_address ? invite.invited_wallet_address.slice(0, 8) + "…" + invite.invited_wallet_address.slice(-5) : "Anyone with this personal link"}</b><small>{invite.used_count >= invite.max_uses ? "Used" : "Ready to use"} · One-time link</small></div>
        <button className="secondary-wide" type="button" disabled={invite.used_count >= invite.max_uses} onClick={() => copy(invite.invite_code)}>{invite.used_count >= invite.max_uses ? "Used" : "Copy link ↗"}</button>
      </div>)}
    </div>
  </section>;
}
