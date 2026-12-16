import { useCallback, useEffect, useState } from "react";
import { Download, Clock3, Copy, LoaderCircle, ShieldCheck, UserMinus, Users, Mail, RefreshCw } from "lucide-react";

type Member = {
  id: number;
  email: string;
  displayName: string;
  pendingVerification: number;
  role: "owner" | "admin" | "member";
  createdAt: string;
};
type Invitation = {
  id: string;
  email: string;
  role: "admin" | "member";
  expiresAt: number;
  createdAt: string;
};
type AdminEvent = { id: number; action: string; target: string; createdAt: string };
type Props = {
  api: (path: string, init?: RequestInit) => Promise<Response>;
  role: "owner" | "admin" | "member";
  workspaceSlug: string;
  userId: number;
};

export default function WorkspaceAdminPanel({ api, role, workspaceSlug, userId }: Props) {
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [feedback, setFeedback] = useState<{ id: number; message: string; createdAt: string }[]>([]);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"admin" | "member">("member");
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteHtml, setInviteHtml] = useState("");
  const [canEmail, setCanEmail] = useState(false);
  const [sendEmail, setSendEmail] = useState(true);

  function downloadInvitation() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([inviteHtml], { type: "text/html;charset=utf-8" }));
    link.download = workspaceSlug + "-invitation.html";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const isOwner = role === "owner";

  const refresh = useCallback(async () => {
    const response = await api("/api/auth/members");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load workspace members.");
    setError("");
    setCanEmail(Boolean(data.canEmail));
    setMembers(data.members || []);
    setInvitations(data.invitations || []);
    setEvents(data.events || []);
  }, [api]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        refresh(),
        isOwner && api("/api/feedback").then(async (response) => {
          if (!response.ok) throw Error("Could not load feedback.");
          setFeedback((await response.json()).feedback);
        }),
      ]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load workspace members.");
    } finally {
      setLoading(false);
    }
  }, [refresh, isOwner]);
  useEffect(() => { void reload(); }, [reload]);

  const visibleMembers = members.filter((member) =>
    (member.email + " " + member.displayName).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const metrics = [
    ["Team members", members.length, Users],
    ["Owners & admins", members.filter((m) => m.role !== "member").length, ShieldCheck],
    ["Pending invitations", invitations.length, Mail],
  ] as const;

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setInviteUrl("");
    setError("");
    setNotice("");
    try {
      const response = await api("/api/auth/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, role: memberRole, sendEmail: canEmail && sendEmail }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Invitation could not be created.");
      setInviteUrl(data.link);
      setInviteHtml(data.html);
      setEmail("");
      setSendEmail(true);
      setNotice(data.delivery === "smtp" ? "Your mail server accepted the invitation."
        : data.delivery === "failed" ? "Delivery failed. You can still copy the link or download the invitation."
        : data.delivery === "preview" ? "HTML saved in data/mail-preview. No email sent."
        : "Invitation ready to share. No email sent.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invitation could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(member: Member) {
    if (!window.confirm(`Remove ${member.email} from this workspace? Their active sessions will be revoked.`)) return;
    setError("");
    try {
      const response = await api(`/api/auth/members/${member.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Member could not be removed.");
      }
      setNotice(`${member.email} was removed and signed out.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Member could not be removed.");
    }
  }

  async function revokeInvitation(invitation: Invitation) {
    setError("");
    try {
      const response = await api(`/api/auth/invitations/${encodeURIComponent(invitation.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Invitation could not be revoked.");
      setInviteUrl("");
      setNotice(`Invitation for ${invitation.email} was revoked.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invitation could not be revoked.");
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice("Invitation link copied.");
    } catch {
      setError("Select the invitation link and copy it manually.");
    }
  }

  return (
    <section className="page-content admin-portal">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Admin portal</span>
          <h2>Team <em>&amp; access</em></h2>
          <p>Manage accounts and invitations for {workspaceSlug}.</p>
        </div>
        <button className="outline-button" disabled={loading || busy} onClick={() => void reload()}>
          <RefreshCw className={loading ? "spin" : ""} size={15} />Refresh
        </button>
      </div>
      <div className="portal-stats">
        {metrics.map(([label, count, Icon]) => <div key={label}>
          <span><Icon size={19} />{label}</span><strong>{loading ? "—" : count}</strong>
        </div>)}
      </div>
      {error && <p className="ma-error" role="alert">{error}</p>}
      {notice && !error && <p className="feedback-success" role="status">{notice}</p>}
      <div className="settings-grid">
        <article className="settings-card">
          <span className="card-kicker"><Users size={14} /> MEMBERS · {members.length}</span>
          <input type="search" aria-label="Search members" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" />
          {visibleMembers.map((member) => (
            <div className="document-row" key={member.id}>
              <span className="doc-icon"><Users size={16} /></span>
              <div className="doc-details">
                <b>{member.displayName || member.email}</b>
                <small>{member.email} · {member.pendingVerification ? "Awaiting email verification" : "Joined " + new Date(member.createdAt).toLocaleDateString()}</small>
              </div>
              <span className="role-tag">{member.role}</span>
              {member.id !== userId && member.role !== "owner" && (isOwner || member.role === "member") &&
                !(workspaceSlug === "axiom-preview" && member.email === "member@example.test") && (
                <button className="outline-button small-action" onClick={() => void removeMember(member)} title="Remove member">
                  <UserMinus size={14} /> Remove
                </button>
              )}
            </div>
          ))}
          {!loading && !visibleMembers.length && <p>No matching members.</p>}
        </article>
        <form className="settings-card" onSubmit={invite}>
          <span className="card-kicker"><ShieldCheck size={14} /> INVITE A TEAMMATE</span>
          <label>Email address<input type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@firm.com" /></label>
          <label>Workspace role
            <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as "admin" | "member")}>
              <option value="member">Member</option>
              {isOwner && <option value="admin">Organization admin</option>}
            </select>
          </label>
          <p>Copy a private link or download the HTML invitation. Each link works once and expires in 72 hours.</p>
          {!loading && !canEmail && <p role="status">{workspaceSlug === "axiom-preview"
            ? "Shared demo. Email is disabled here. Sign in to your own workspace to send invitations."
            : "Email is disconnected. Run Setup Gmail.cmd in the Axiom folder, then select Refresh. Until then, only links and previews are available."}</p>}
          {canEmail && <label className="invite-email-option">
            <input type="checkbox" checked={sendEmail} disabled={busy} onChange={(e) => setSendEmail(e.target.checked)} />
            Send invitation by email
          </label>}
          <button className="dark-button" disabled={busy || loading || !email.trim()}>
            {busy ? <LoaderCircle size={14} className="spin" /> : <Users size={14} />}
            {busy ? "Creating invitation…" : canEmail && sendEmail ? "Send invitation" : "Create link only"}
          </button>
          {inviteUrl && <div className="setting-note" style={{ overflowWrap: "anywhere" }}>
            <span>{inviteUrl}</span>
            {["127.0.0.1", "localhost"].includes(new URL(inviteUrl).hostname) &&
              <small>This link works only on the computer running Axiom.</small>}
            <button type="button" className="outline-button small-action" onClick={downloadInvitation}><Download size={13} /> Download HTML</button>
            <button type="button" className="outline-button small-action" onClick={() => void copyInvite()}><Copy size={13} /> Copy link</button>
          </div>}
        </form>
      </div>
      {!!invitations.length && <article className="settings-card" style={{ marginTop: 18 }}>
        <span className="card-kicker">PENDING INVITATIONS · {invitations.length}</span>
        {invitations.map((invitation) => (
          <div className="document-row" key={invitation.id}>
            <span className="doc-icon"><Clock3 size={16} /></span>
            <div className="doc-details"><b>{invitation.email}</b><small>{invitation.role} · Expires {new Date(invitation.expiresAt * 1000).toLocaleString()}</small></div>
            {(isOwner || invitation.role === "member") &&
              <button className="outline-button small-action" onClick={() => void revokeInvitation(invitation)}>Revoke</button>}
          </div>
        ))}
      </article>}
      <article className="settings-card" style={{ marginTop: 18 }}>
        <span className="card-kicker">RECENT ADMIN ACTIVITY</span>
        {events.length ? events.map((event) => (
          <div className="document-row" key={event.id}>
            <span className="doc-icon"><ShieldCheck size={16} /></span>
            <div className="doc-details"><b>{event.action.replaceAll("_", " ")}</b><small>{event.target} · {new Date(event.createdAt).toLocaleString()}</small></div>
          </div>
        )) : <p>No member or invitation changes recorded yet.</p>}
      </article>
      {isOwner && <article className="settings-card" style={{ marginTop: 18 }}>
        <span className="card-kicker">RECENT WORKSPACE FEEDBACK</span>
        {feedback.length ? feedback.map((item) => (
          <div key={item.id}>
            <small>{new Date(item.createdAt).toLocaleString()}</small>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.message}</p>
          </div>
        )) : <p>No feedback received yet.</p>}
      </article>}
    </section>
  );
}
