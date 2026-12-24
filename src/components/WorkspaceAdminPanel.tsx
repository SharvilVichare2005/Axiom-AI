import { FileDownload } from "./FileDownload";
import "./AdminHome.css";
import { useCallback, useEffect, useState } from "react";
import { Download, Clock3, Copy, LoaderCircle, ShieldCheck, UserMinus, Users, Mail, RefreshCw } from "lucide-react";

type Member = {
  id: number;
  email: string;
  displayName: string;
  pendingVerification: number; blockedAt:string|null; sessions:number;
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
  team?:React.ReactNode;
};

export default function WorkspaceAdminPanel({ api, role, workspaceSlug, userId, team }: Props) {
  const [cloud,setCloud]=useState<{configured:boolean;status:string;lastSync?:string;paused:boolean;pending:number;runs:{operation:string;stage:string;status:string;updated_at:string}[]}>();
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [feedback, setFeedback] = useState<{ id: number; message: string; createdAt: string }[]>([]);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [logins,setLogins]=useState<AdminEvent[]>([]);
  const [files,setFiles]=useState<{id:string|number;name:string;email:string;kind:string;createdAt:string}[]>([]);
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

  const connected=team!==undefined;
  const [stored,setStored]=useState<{account_id:number;total:number;latest:string}[]>([]);
  const refreshCloud=useCallback(async()=>{
    try{
      const r=await api("/api/admin/nhost");
      setCloud(r.ok?await r.json():undefined);
    }catch{setCloud(undefined);}
  },[api]);
  async function toggleSync(){
    if(!cloud||busy)return;
    setBusy(true);
    try{
      const r=await api("/api/admin/nhost",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({paused:!cloud.paused})});
      if(!r.ok)throw Error();
      setCloud(await r.json());setError("");
    }catch{setError("Could not confirm sync settings. Refresh to check the current status.");}
    finally{setBusy(false);}
  }
  const refresh = useCallback(async () => {
    if(connected){
      const r=await api("/api/dashboard")
      if(!r.ok)throw Error("Could not load workspace data.")
      const data=await r.json()
      setMembers(data.members);setInvitations(data.invitations);setStored(data.files)
      const recent=data.members.filter((m:Member&{last_login:string})=>m.last_login).map((m:Member&{last_login:string})=>({id:m.id,action:"Last sign-in",target:m.email,createdAt:m.last_login}))
      setLogins(recent);setEvents(recent);setCanEmail(true);setError("")
      return
    }
    void refreshCloud();
    const response = await api("/api/auth/members");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load workspace members.");
    setError("");
    setCanEmail(Boolean(data.canEmail));
    setMembers(data.members || []);
    setInvitations(data.invitations || []);
    setEvents(data.events || []);
    setLogins(data.logins||[]);
    const archive=await api("/api/admin/files");
    if(!archive.ok) throw Error("File archive unavailable");
    setFiles((await archive.json()).files);
  }, [api,refreshCloud,connected]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        refresh(),
        isOwner && !connected && api("/api/feedback").then(async (response) => {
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

  async function access(m:Member,action:string){
    if(!confirm(action+" "+m.email+"?"+(action==="unblock"?"":" All sessions will end."))) return;
    setBusy(true);
    try{
      const result=await api("/api/auth/members/"+m.id+"/access",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action})});
      if(!result.ok) throw Error("Could not update access.");
      setNotice("Access updated for "+m.email);
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Update failed");}
    finally{setBusy(false);}
  }
  const [view,setView]=useState("Overview");
  const [filter,setFilter]=useState("All");
  const pending=members.filter(m=>m.pendingVerification).length;
  const verified=members.length-pending;
  const percent=members.length?Math.round(100*verified/members.length):0;
  const directory=view==="Team";
  const overview=view==="Overview";
  useEffect(()=>{
    if(connected||view!=="Nhost")return;
    void refreshCloud();
    const timer=setInterval(()=>{if(!document.hidden&&!busy)void refreshCloud();},10000);
    return ()=>clearInterval(timer);
  },[view,refreshCloud,busy]);
  const inviting=view==="Invitations";
  const visibleMembers = members.filter((member) =>
    (filter==="All" || (filter==="Blocked" && !!member.blockedAt) || (filter==="Admins" && member.role!=="member") || (filter==="Members" && member.role==="member") || (filter==="Unverified" && !!member.pendingVerification)) &&
    (member.email + " " + member.displayName).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const metrics = [
    ["Team members", members.length, Users],
    ["Owners & admins", members.filter((m) => m.role !== "member").length, ShieldCheck],
    [connected&&!isOwner?"Awaiting verification":"Pending invitations", connected&&!isOwner?pending:invitations.length, Mail],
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
      <div className="adm-banner">
        <svg viewBox="0 0 560 200" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({length:40},(_,i)=><path key={i} d={"M0 "+(205+i*2)+" Q180 "+(20-i*3)+" 300 "+(110+i*2)+" T580 "+(5+i*4)}/>)}
        </svg>
        <small>AXIOM AI  /  {role.toUpperCase()}</small>
        <h2>Workspace administration</h2>
        <p>{workspaceSlug} · {workspaceSlug==="axiom-preview"?"Shared demo · Use sample data only":loading?"Checking delivery…":connected&&!isOwner?"Administrator":canEmail?"Email invitations enabled":"Link invitations"}{cloud?.configured && <> · Nhost {cloud.status}</>}</p>
        <div>{(!connected||isOwner)&&<button onClick={()=>{setView("Invitations");requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".admin-portal input[type=email]")?.focus())}}><Mail size={16}/>{connected?"Invite admin":"Invite teammate"}</button>}
        <button disabled={busy||loading} onClick={()=>void reload()}><RefreshCw size={15} className={loading?"spin":""}/>Refresh</button></div>
      </div>
      <nav className="adm-tabs" aria-label="Administration">
        {["Overview","Team",...(!connected||isOwner?["Invitations"]:[]),"Sign-ins","Files","Activity","Nhost",...(isOwner&&!connected?["Feedback"]:[])].map(t=>
          <button key={t} aria-pressed={view===t} onClick={()=>{if(connected&&inviting&&t!=="Invitations")void reload();setView(t);setFilter("All");setSearch("");setNotice("")}}>{t}</button>)}
      </nav>
      {connected&&view==="Nhost"&&<article className="settings-card"><h3>Nhost PostgreSQL</h3><p>{error||loading?"Checking connection":members.length+" accounts and "+stored.reduce((n,x)=>n+x.total,0)+" saved reports"}</p></article>}
      {connected&&view==="Files"&&<article className="settings-card"><h3>Report storage</h3><p>Only the account holder can open a saved report.</p>{stored.map(x=><div key={x.account_id} className="document-row"><div className="doc-details"><b>{members.find(m=>m.id===x.account_id)?.email}</b><small>Last saved {new Date(x.latest).toLocaleString()}</small></div><span className="role-tag">{x.total} reports</span></div>)}{!stored.length&&<p>No reports yet.</p>}</article>}
      {connected&&inviting&&isOwner&&<div key={String(loading)}>{!loading&&team}</div>}
      {!connected&&view==="Nhost"&&<article className="settings-card">
        <h3>Nhost sync</h3>
        {!cloud?<p>Status unavailable. Refresh to retry.</p>:<>
          <p role="status"><strong>{cloud.status}</strong>{cloud.configured&&<> · {cloud.pending} pending · Last sync {cloud.lastSync?new Date(cloud.lastSync).toLocaleString():"pending"}</>}</p>
          {cloud.configured&&<><p>Workspace records and files are encrypted before upload. Operation names, IDs, stages and times are visible in the private database. Pausing keeps cloud records. In-flight writes may finish. Queued changes and deletions sync on resume.</p>
          {isOwner&&<button className="outline-button" disabled={busy} onClick={toggleSync}>{cloud.paused?"Resume sync":"Pause sync"}</button>}</>}
          <h3>Recent workspace processes</h3>
          {!cloud.runs.length&&<p>No recent processes.</p>}
          {cloud.runs.map((run,i)=><div key={i} className="document-row">
            <div className="doc-details"><b>{run.operation}{run.stage?" · "+run.stage:""}</b><small>{new Date(run.updated_at).toLocaleString()}</small></div><span className="role-tag">{run.status}</span>
          </div>)}
        </>}
      </article>}
      {overview&&<div className="adm-metrics">
        {metrics.map(([label,count,Icon],i)=><button key={label} onClick={()=>{setView(i===2&&(!connected||isOwner)?"Invitations":"Team");setSearch("");setFilter(i===1?"Admins":i===2&&connected&&!isOwner?"Unverified":"All")}}>
          <Icon size={21}/><b>{loading||error&&!members.length?"—":count}</b><span>{label}</span>
        </button>)}
      </div>}
      {error && <p className="ma-error" role="alert">{error}</p>}
      {notice && !error && <p className="feedback-success" role="status">{notice}</p>}
      {(view==="Sign-ins"||(!connected&&view==="Files"))&&<article className="settings-card">
        <h3>{view==="Files"?"Workspace files":connected?"Latest sign-in per account":"Recent sign-in requests"}</h3>
        <input type="search" value={search} aria-label="Filter records" placeholder="Search records by email, name or status" onChange={e=>setSearch(e.target.value)}/>
        {view==="Files"?files.filter(f=>(f.name+" "+f.kind+" "+f.email).toLowerCase().includes(search.toLowerCase())).map(f=>
          <div className="document-row" key={f.kind+f.id}><span className="role-tag">{f.kind}</span><div className="doc-details"><b style={{overflowWrap:"anywhere"}}>{f.name}</b><small>{f.email} · {new Date(f.createdAt).toLocaleString()}</small></div>
          <FileDownload api={api} path={"/api/admin/files/"+f.kind+"/"+f.id} pdf={f.kind==="report"}/></div>)
          :logins.filter(l=>(l.target+" "+l.action.replaceAll("_"," ")).toLowerCase().includes(search.toLowerCase())).map(l=>
          <div className="document-row" key={l.id}><ShieldCheck size={16}/><div className="doc-details"><b>{l.target}</b><small>{new Date(l.createdAt).toLocaleString()}</small></div><span className="role-tag">{l.action.replaceAll("_"," ")}</span></div>)}
        {!(view==="Files"?files:logins).length&&<p>No records yet.</p>}
      </article>}
      {(overview||directory||inviting)&&<div className={"adm-layout "+(directory?"wide":"")}>
        {overview&&<article className="settings-card adm-verification">
          <h3>Email verification</h3>
          <div><b style={{background:"conic-gradient(#147963 "+percent+"%,#e6eeea 0)"}}><span>{loading||!members.length?"—":percent+"%"}</span></b>
          <div><p>{verified} verified</p><p>{pending} awaiting verification</p>
          <button onClick={()=>{setFilter("Unverified");setSearch("");setView("Team")}}>Review accounts →</button></div></div>
        </article>}
        {directory&&<>
        <article className="settings-card">
          <span className="card-kicker"><Users size={14} /> MEMBERS · {members.length}</span>
          <div className="adm-filters">{["All","Admins","Members","Unverified","Blocked"].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
          <input type="search" aria-label="Search members" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" />
          {visibleMembers.map((member) => (
            <div className="document-row" key={member.id}>
              <span className="doc-icon"><Users size={16} /></span>
              <div className="doc-details">
                <b>{member.displayName || member.email}</b>
                <small>{member.email} · {member.pendingVerification ? "Awaiting email verification" : connected?"Verified": "Joined " + new Date(member.createdAt).toLocaleDateString()}</small>
              </div>
              <span className="role-tag">{member.role} · {member.blockedAt?"Blocked":member.sessions+" sessions"}</span>
              {member.role==="member"&&!(workspaceSlug==="axiom-preview"&&member.email==="member@example.test")&&<>
                <button className="outline-button small-action" disabled={busy} onClick={()=>void access(member,member.blockedAt?"unblock":"block")}>{member.blockedAt?"Unblock":"Block"}</button>
                <button className="outline-button small-action" disabled={busy||!member.sessions} onClick={()=>void access(member,"logout")}>Force logout</button>
              </>}
              {!connected&&member.id !== userId && member.role !== "owner" && (isOwner || member.role === "member") &&
                !(workspaceSlug === "axiom-preview" && member.email === "member@example.test") && (
                <button className="outline-button small-action" onClick={() => void removeMember(member)} title="Remove member">
                  <UserMinus size={14} /> Remove
                </button>
              )}
            </div>
          ))}
          {!loading && !visibleMembers.length && <p>No matching members.</p>}
        </article>
        </>}
        {!connected&&inviting&&<form className="settings-card" onSubmit={invite}>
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
        </form>}
      {!connected&&inviting && <article className="settings-card" style={{ marginTop: 18 }}>
        <span className="card-kicker">PENDING INVITATIONS · {invitations.length}</span>
        {!invitations.length&&<p>No outstanding invitations.</p>}
        {invitations.map((invitation) => (
          <div className="document-row" key={invitation.id}>
            <span className="doc-icon"><Clock3 size={16} /></span>
            <div className="doc-details"><b>{invitation.email}</b><small>{invitation.role} · Expires {new Date(invitation.expiresAt * 1000).toLocaleString()}</small></div>
            {(isOwner || invitation.role === "member") &&
              <button className="outline-button small-action" onClick={() => void revokeInvitation(invitation)}>Revoke</button>}
          </div>
        ))}
      </article>}
      {overview&&<article className="settings-card adm-access"><h3>Workspace roles</h3>
        {(["owner","admin","member"] as const).map(r=><div key={r}><span>{r}</span><b>{members.filter(m=>m.role===r).length}</b></div>)}
      </article>}
      </div>}
      {(overview||view==="Activity")&&<article className="settings-card" style={{ marginTop: 18 }}>
        <span className="card-kicker">{connected?"LATEST ACCOUNT SIGN-INS":"RECENT ADMIN ACTIVITY"}</span>
        {events.length ? events.slice(0,overview?4:events.length).map((event) => (
          <div className="document-row" key={event.id}>
            <span className="doc-icon"><ShieldCheck size={16} /></span>
            <div className="doc-details"><b>{event.action.replaceAll("_", " ")}</b><small>{event.target} · {new Date(event.createdAt).toLocaleString()}</small></div>
          </div>
        )) : <p>No member or invitation changes recorded yet.</p>}
      </article>}
      {view==="Feedback"&&isOwner && <article className="settings-card" style={{ marginTop: 18 }}>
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
