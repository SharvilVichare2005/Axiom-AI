import {AxiomMark} from "./AxiomMark"
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, Building2, Eye, EyeOff, Landmark, LoaderCircle, LockKeyhole,
  Mail, PlayCircle, ShieldCheck, UserRound, CircleHelp, X,
} from "lucide-react";

export type Session = {
  user: { isOwner?:boolean; id: number; workspaceSlug: string; email: string; role: "owner" | "admin" | "member" };
  csrfToken: string;
};

export function Wordmark() {
  return <span className="axiom-logo"><AxiomMark/>Axiom <span>AI</span></span>;
}

export default function PortalAccess({ onSession }: {
  onSession: (data: Session, admin: boolean) => void;
}) {
  const guide = useRef<HTMLDialogElement>(null);
  const [redirect, setRedirect] = useState<"admin" | "user">();
  const [customId, setCustomId] = useState(false);
  const invitation = new URLSearchParams(window.location.hash.slice(1));
  const [mode, setMode] = useState(invitation.has("verify") ? "verify" : invitation.get("invite") ? "invite" : "login");
  const [preview, setPreview] = useState(false);
  const [sent, setSent] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [needsPassword,requirePassword]=useState(false);
  const [recover,setRecover]=useState(invitation.has("reset"))
  const [notice,notify]=useState("")
  const verifying = mode === "verify";
  const pending = mode === "pending";
  const [admin, setAdmin] = useState(location.pathname === "/admin");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const verificationStarted = useRef(false);
  const [workspace, setWorkspace] = useState(invitation.get("workspace") || "");
  const [email, setEmail] = useState("");
  const login = mode === "login";
  const joining = mode === "invite";
  const action = login ? "Sign in" : joining ? "Join workspace" : admin ? "Create admin account" : "Create user account";

  function switchPortal(next: boolean) {
    setRedirect(undefined);
    setAdmin(next);
    setError("");
    window.history.replaceState({}, "", next ? "/admin" : "/");
  }

  async function authenticate(demo: boolean, form?: HTMLFormElement) {
    setRedirect(undefined);
    setBusy(true);
    setError("");
    const fields = form ? Object.fromEntries(new FormData(form)) : {};
    const portal = admin ? "admin" : "user";
    const body = demo ? { portal }
      : verifying ? { ...fields, token: invitation.get("verify") }
      : joining ? { ...fields, token: invitation.get("invite") }
      : pending ? { ...fields, portal, workspaceSlug: workspace, email }
      : { ...fields, portal };
    const route = demo ? "demo" : joining ? "invitations/accept"
      : verifying ? "verify-email" : pending ? "resend-verification" : mode;
    try {
      const response = await fetch("/api/auth/" + route, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if(verifying)requirePassword(!!data.needsPassword);
      if (data.verificationRequired) {
        setEmail(data.user.email);
        setWorkspace(data.user.workspaceSlug);
        switchPortal(data.portal === "admin");
        setVisible(false);
        setPreview(data.delivery === "preview");
        setSent(response.ok);
        setShowResend(!response.ok);
        setMode("pending");
        form?.reset();
        if (!response.ok) setError(data.error);
        return;
      }
      if (data.requiredPortal) setRedirect(data.requiredPortal);
      if (response.status === 429) throw Error("Too many attempts. Please try again later.");
      if (!response.ok) throw Error(data.error || "Could not open this workspace.");
      const openAdmin = data.user.role !== "member";
      if (verifying) switchPortal(openAdmin);
      onSession(data, verifying ? openAdmin : admin);
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "Could not reach the workspace. Try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!verifying) return;
    // Fetching the email URL or preloading a hidden tab must not redeem a link.
    function openLink() {
      if (document.visibilityState !== "visible" || verificationStarted.current) return;
      verificationStarted.current = true;
      void authenticate(false);
    }
    document.addEventListener("visibilitychange", openLink);
    openLink();
    return () => document.removeEventListener("visibilitychange", openLink);
  }, [verifying]);

  return (
    <main className="access">
      <div className="access-art">
        <div className="celestial" aria-hidden="true">
          <span className="orbit" /><span className="orbit inner" />
        </div>
        <div className="stardust" aria-hidden="true" />
        <Wordmark />
        <div className="art-title">Legal intelligence.<br /><em>Clearer decisions.</em></div>
      </div>
      <div className="access-body">
        <form className="access-form" key={recover?"recover":mode} onSubmit={(event) => {
          event.preventDefault();
          if(recover){
            const fields=Object.fromEntries(new FormData(event.currentTarget))
            setBusy(true);notify("")
            fetch("/api/auth/reset",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...fields,admin,token:invitation.get("reset")})})
              .then(async r=>{if(!r.ok)throw Error((await r.json()).error||"Try again later.")
                if(invitation.has("reset")){history.replaceState(null,"",location.pathname);setRecover(false);notify("Password changed. Sign in with your new password.")}
                else notify("If your account is eligible, a reset link will arrive by email. It expires in 20 minutes.")
              }).catch(e=>notify(e.message)).finally(()=>setBusy(false))
            return
          }
          void authenticate(false, event.currentTarget);
        }}>
          {notice&&<p role="status">{notice}</p>}
          {recover?<><span className="eyebrow">{admin?"Admin":"User"} portal</span><h1>Reset password</h1>
          {invitation.has("reset")?<><p>Use at least 12 characters with uppercase, lowercase, a number and a symbol.</p><label>New password<span className="field"><LockKeyhole/><input type="password" required name="password" autoComplete="new-password" minLength={12} maxLength={256}/></span></label></>:<label>Account email<span className="field"><Mail/><input type="email" required name="email"/></span></label>}
          <button disabled={busy} style={{background:"#125444",color:"white",padding:14,borderRadius:10}}>{invitation.has("reset")?"Save new password":"Email reset link"}</button><a href={location.pathname}>Back to sign in</a></>:verifying || pending ? <>
            <div className="mail-emblem">{verifying ? <ShieldCheck /> : <Mail />}</div>
            <span className="eyebrow">{admin ? "Admin" : "User"} portal</span>
            <h1>{verifying ? needsPassword ? "Confirm your password" : error ? "Could not sign in" : "Signing you in" : preview ? "Local email preview" : "Check your email"}</h1>
            {verifying ? !error && <p role="status"><LoaderCircle className="spin" size={16} /> Verifying your email and opening your dashboard…</p> : <>
              <p>Account <strong>{email}</strong><br />Workspace ID <strong>{workspace}</strong></p>
              {preview ? <p>No email was sent. To enable delivery, run Setup Gmail.cmd on the server and request another link. For a local test, open the matching HTML file in <strong>data/mail-preview</strong> in your project folder.</p>
                : <p>Open the verification link in your inbox. Check your spam folder if it hasn’t arrived.</p>}
              <small>{import.meta.env.MODE==="connected"?"Another browser will ask for your password. ":""}Links expire after 30 minutes. Only the newest link works.</small>
              {sent && <div role="status">{preview ? "Preview saved." : "Verification email sent."}</div>}
              {showResend && <label>Password to resend
                <span className="field"><LockKeyhole /><input required name="password" type="password" autoComplete="current-password" maxLength={256} placeholder="Enter your password" /></span>
              </label>}
            </>}
            {error && <div role="alert">{error}</div>}
            {verifying && needsPassword && <label>Axiom password<span className="field"><LockKeyhole/><input required name="password" type="password" autoComplete="current-password" maxLength={256} placeholder="Enter your Axiom password"/></span></label>}
            {verifying && !error ? null : pending && !showResend ? <button className="access-primary" type="button" onClick={() => {
              setSent(false);
              setShowResend(true);
            }}>Request another link</button> : <button className="access-primary" disabled={busy}>
              {verifying ? needsPassword ? "Verify and sign in" : "Retry verification" : "Resend verification link"}
              {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />}
            </button>}
            <div className="access-switch">
              <button type="button" disabled={busy} onClick={() => {
                switchPortal(admin);
                setMode("login");
                setVisible(false);
                }}>Back to sign in</button>
            </div>
          </> : <>
          <h1>{login ? admin ? "Admin sign in" : "Welcome back" : action}</h1>
          <p>{login ? admin ? "Manage your team and workspace access." : "Sign in to your legal workspace."
            : joining ? "Set up your account for " + workspace + " and verify your email." : admin
              ? "Create a new team workspace. Verify your email to open the admin dashboard."
              : "Create a personal workspace. Verify your email to start chatting with your documents."}</p>
          {!admin&&import.meta.env.MODE==="connected"&&<GoogleLogin/>}
          {!login && <label>Full name
            <span className="field"><UserRound /><input required name="displayName" autoComplete="name" maxLength={120} placeholder="Your name" /></span>
          </label>}
          {mode === "register" && <label>Workspace name
            <span className="field"><Landmark /><input required name="workspaceName" maxLength={120}
              placeholder={admin ? "Your firm or team" : "My workspace"} onChange={(event) => {
                if (!customId) {
                  const id = event.target.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
                  setWorkspace(id.slice(0, 48).replace(/^-|-$/g, ""));
                }
              }} /></span>
          </label>}
          {!joining && <>
            <div className="workspace-help">
              <label htmlFor="workspace-id">Workspace ID</label>
              <button type="button" onClick={() => guide.current?.showModal()}>
                <CircleHelp size={14} />Sign-in help
              </button>
            </div>
              <span className="field"><Building2 /><input required name="workspaceSlug" value={workspace} minLength={2} maxLength={48}
                id="workspace-id" autoCapitalize="none" spellCheck={false} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Use lowercase letters, numbers and single hyphens"
                onChange={(e) => {
                  setCustomId(true);
                  setWorkspace(e.target.value.toLowerCase());
                }} placeholder="e.g. acme-legal" /></span>
            {!login && <small>Save this ID for future sign-ins.</small>}
            <label>Email address
              <span className="field"><Mail /><input required name="email" type="email" autoComplete="username" maxLength={254}
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" /></span>
            </label>
          </>}
          {login&&import.meta.env.MODE==="connected"&&<button type="button" style={{color:"#116551",alignSelf:"end",background:"transparent",border:0}} onClick={()=>{setError("");setRecover(true);notify("")}}>Forgot password?</button>}
          <label htmlFor="password">Password</label>
          <div className="field">
            <LockKeyhole /><input required name="password" id="password" autoComplete={login ? "current-password" : "new-password"}
              type={visible ? "text" : "password"} placeholder={login ? "Enter your password" : "Create a password"} minLength={login ? 1 : 12} maxLength={256} />
            <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {!login && <small>Use 12+ characters with uppercase and lowercase letters, a number and a symbol.</small>}
          {error && <div role="alert">{error}</div>}
          {redirect && <button type="button" className="access-demo" style={{marginTop:12}} onClick={() => switchPortal(redirect === "admin")}>
            Switch to {redirect === "admin" ? "Admin" : "User"} portal <ArrowRight size={16}/>
          </button>}
          <button className="access-primary" disabled={busy}>{action}{busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />}</button>

          {import.meta.env.DEV && login && <>
            <div className="or">or</div>
            <button type="button" className="access-demo" disabled={busy} onClick={() => void authenticate(true)}>
              <PlayCircle size={18} />{admin ? "Explore admin demo" : "Explore demo workspace"}
            </button>
          </>}
          {!admin&&<div className="access-switch">
            {login ? "New to Axiom?" : "Already have an account?"}{" "}
            <button type="button" disabled={busy} onClick={() => {
              setRedirect(undefined);
              setMode(login ? "register" : "login");
              setError("");
              setVisible(false);
              if (login) {
                setWorkspace("");
                setCustomId(false);
              }
              if (joining) switchPortal(false);
            }}>{login ? "Create account" : "Sign in"}</button>
          </div>}
          <div className="access-switch"><a href={admin?"/":"/admin"}>{admin?"Back to user login":"Owner or administrator? Sign in here"}</a></div>
          <small>Workspace administrators can access saved documents and reports.</small>
          </>}
        </form>
      </div>
      <dialog className="sign-guide" ref={guide} aria-labelledby="guide-heading">
        <button type="button" aria-label="Close help" onClick={() => guide.current?.close()}><X size={19} /></button>
        <h2 id="guide-heading">Signing in to Axiom</h2>
        <h3>First time here?</h3>
        <p>Choose <b>User portal</b> for personal document chat or <b>Admin portal</b> to manage a new team. Select <b>Create account</b>, fill in your details and save your workspace ID. Open the verification link to sign in to your dashboard.</p>
        <h3>Joining a team?</h3>
        <p>Open your invitation link on this computer. Set your name and password, then open the verification link to go directly to your dashboard.</p>
        <h3>Returning to a workspace?</h3>
        <p>Choose <b>User portal</b> for contracts or <b>Admin portal</b> for team access. Enter your workspace ID, email and password. Owners and administrators sign in through the Admin portal. Members use the User portal.</p>
        {import.meta.env.DEV && <p>To try Axiom with sample files, choose either portal and select its demo button. No account required.</p>}
      </dialog>
    </main>
  );
}

function GoogleLogin(){
 const ref=useRef<HTMLDivElement>(null)
 const [error,show]=useState("")
 useEffect(()=>{
 let live=true
 void fetch("/api/google-config",{method:"POST",headers:{"content-type":"application/json"},body:"{}"}).then(r=>r.json()).then(({clientId})=>{
 if(!clientId||!live)return
 function render(){
 if(!live||!ref.current)return
 const id=(window as any).google.accounts.id
 id.initialize({client_id:clientId,callback:async({credential}:{credential:string})=>{
 try{
 const r=await fetch("/api/google",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({credential})})
 if(r.ok)location.replace("/")
 else show((await r.json()).error)
 }catch{show("Google sign-in unavailable.")}
 }})
 id.renderButton(ref.current,{theme:"outline",size:"large"})
 }
 if((window as any).google?.accounts)render()
 else{const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.onload=render;document.head.append(script)}
 }).catch(()=>{})
 return ()=>{live=false}
 },[])
 return <><div ref={ref}/>{error&&<p role="alert">{error}</p>}</>
}
