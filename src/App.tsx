import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { readJsonLines } from "../shared/ndjson";
import FailureHelp,{failure} from "./components/FailureHelp";
import {issueFor} from "../shared/assistance";
import { Orb } from "./components/Orb";
const MemberChat=lazy(()=>import("./components/MemberChat"));
import UserDashboard from "./components/UserDashboard";
import PortalAccess, { Wordmark, type Session } from "./components/PortalAccess";
import {
  LogOut,
  ChevronRight,
  FolderOpen,
  ArrowRight,
  Award,
  BookOpen,
  BriefcaseBusiness,
  Check,
  CircleHelp,
  Database,
  FileSearch,
  FileText,
  Gavel,
  Grid2X2,
  History,
  Library,
  LoaderCircle,
  LockKeyhole,
  Menu,
  MessageSquareText,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";

const MaReviewPanel = lazy(() => import("./components/MaReviewPanel"));
const ResearchBenchmarkPanel = lazy(() => import("./components/ResearchBenchmarkPanel"));
const ProjectDefensePanel = lazy(() => import("./components/ProjectDefensePanel"));
const WorkspaceAdminPanel = lazy(() => import("./components/WorkspaceAdminPanel"));

type Doc = {
  reviewId?: string;
  reviewStatus?: string;
  id: number;
  name: string;
  mime: string;
  size: number;
  created_at: string;
};
type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: { label: string; url: string }[];
};
type ChatEvent =
  | { delta: string }
  | { error: string }
  | { done: true; answer: string; conversationId: string; sources: Message["sources"] };

type Health = {
  ai: { online: boolean; available: boolean; model: string };
};
const sections = [
  ["Workspace", [
    ["Admin portal", Grid2X2], ["Overview", Users], ["Contract review", FileSearch], ["Documents", FolderOpen],
    ["Matters", BriefcaseBusiness], ["Assistant", MessageSquareText], ["History", History],
  ]],
  ["Resources", [
    ["Legal research", Gavel], ["Knowledge base", Library],
    ["Research Benchmark", Award], ["Project Defense", BookOpen],
  ]],
  ["Account", [
    ["Settings", Settings2], ["Help & feedback", CircleHelp],
  ]],
] as const;
const starters = [
  [
    "Research a legal question",
    "Find Indian law with official source links",
    "Research the Indian legal position on enforceability of non-compete clauses. Explain uncertainty and point me to primary authorities.",
    Gavel,
  ],
  [
    "Review a document",
    "Extract clauses, risks, and obligations",
    "Review my uploaded document. Summarize it, identify key obligations and risks, and cite the relevant sections.",
    FileSearch,
  ],
  [
    "Compare positions",
    "Create a structured issue list",
    "Create a practical legal issue checklist for reviewing a commercial agreement under Indian law.",
    ShieldCheck,
  ],
] as const;
export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    if (!welcome) return;
    const id = window.setTimeout(() => setWelcome(false), 1450);
    return () => window.clearTimeout(id);
  }, [welcome]);
  useEffect(() => {
    // A pasted link can change only the fragment of an already-open portal.
    const openAccountLink = () => {
      const link = new URLSearchParams(location.hash.slice(1));
      if (link.has("verify") || link.has("invite")) window.location.reload();
    };
    window.addEventListener("hashchange", openAccountLink);
    return () => window.removeEventListener("hashchange", openAccountLink);
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.has("invite") || params.has("verify")) {
      setSession(null);
      return;
    }
    const controller = new AbortController();
    fetch("/api/auth/session", { signal: controller.signal })
      .then((r) => r.ok ? r.json() : null)
      .then(setSession)
      .catch(() => { if (!controller.signal.aborted) setSession(null); });
    return () => controller.abort();
  }, []);
  if (session === undefined) return <div className="opening"><LoaderCircle className="spin" /> Opening Axiom…</div>;
  if (!session) return <PortalAccess onSession={data => { setWelcome(!matchMedia("(prefers-reduced-motion: reduce)").matches); setSession(data); }} />;
  return <>
    <FailureHelp csrf={session.csrfToken}/>
    <Workspace {...session} adminStart={session.user.role !== "member"} />
    {welcome && <div className="login-reveal" aria-hidden="true"><Orb welcome /><Wordmark /><span className="welcome-rule"/></div>}
  </>;
}

function Workspace({ user, csrfToken, adminStart }: Session & { adminStart: boolean }) {
  const canManage = user.role !== "member";
  const [page, setPage] = useState(adminStart && canManage ? "Admin portal" : "Overview");
  const [reviewDoc, setReviewDoc] = useState<number>();
  const [hasReviewed, setHasReviewed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const main = useRef<HTMLElement>(null);
  const [docs, setDocs] = useState<Doc[]>([]),
    [matters, setMatters] = useState<any[]>([]),
    [health, setHealth] = useState<Health | null>(),
    [history, setHistory] = useState<any[]>([]);
  const [attachments, attach] = useState<number[]>([]);
  const [openingChat, setOpeningChat] = useState(false);
  const [query, setQuery] = useState(""),
    [messages, setMessages] = useState<Message[]>([]),
    [conversationId, setConversationId] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<number>(),
    [mobile, setMobile] = useState(false),
    [toast, setToast] = useState("");
  const [matterName, setMatterName] = useState(""),
    [matterClient, setMatterClient] = useState(""),
    [feedbackText, setFeedbackText] = useState(""),
    [feedbackBusy, setFeedbackBusy] = useState(false),
    [feedbackSent, setFeedbackSent] = useState(false),
    [feedbackError, setFeedbackError] = useState("");
  const [maProcess, setMaProcess] = useState<{
    isRunning: boolean;
    docName?: string;
    step?: string;
    completed?: boolean;
    findingsCount?: number;
  }>({ isRunning: false });
  const handleMaRunningChange = (info: {
    isRunning: boolean;
    docName?: string;
    step?: string;
    completed?: boolean;
    findingsCount?: number;
  }) => {
    setMaProcess(info);
    if (!info.isRunning) void loadWorkspace();
    if (!info.isRunning && info.completed) {
      notify(
        `M&A Review completed for ${info.docName || "contract"}: ${info.findingsCount || 0} grounded findings`,
      );
    }
  };
  const chatRequest = useRef<AbortController | null>(null);
  const file = useRef<HTMLInputElement>(null),
    end = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("x-csrf-token", csrfToken);
    const interactive=!["/api/auth/session","/api/admin/nhost"].includes(path);
    const response = await fetch(path, { ...init, headers }).catch(error=>{
      if(interactive&&!init.signal?.aborted)failure("network");
      throw error;
    });
    if(interactive&&!response.ok&&response.status!==401)failure(issueFor(path,response.status));
    if (response.status === 401) window.location.reload();
    if (response.status === 403) {
      const current = await fetch("/api/auth/session").then((r) => r.ok ? r.json() : null);
      if (current?.csrfToken !== csrfToken) window.location.reload();
    }
    return response;
  }, [csrfToken]);
  useEffect(()=>{
    const check=()=>{void api("/api/auth/session").catch(()=>{});};
    const timer=window.setInterval(check,30000);
    window.addEventListener("focus",check);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",check);};
  },[api]);
  const latest = useRef(0);
  const loadWorkspace = useCallback(async () => {
    const request = ++latest.current;
    try {
      const response = await api("/api/workspace");
      if (!response.ok) throw Error();
      const data = await response.json();
      if (request !== latest.current) return;
      setDocs(data.documents);
      setMatters(data.matters);
      setLoadError(false);
    } catch {
      if (request === latest.current) setLoadError(true);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [api]);
  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.hidden) return;
      void fetch("/api/health", { signal: controller.signal })
        .then((r) => r.ok ? r.json() : null)
        .then(setHealth)
        .catch(() => { if (!controller.signal.aborted) setHealth(null); });
    };
    refresh();
    const timer = window.setInterval(refresh, 45000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    window.history.replaceState({}, "", page === "Admin portal" ? "/admin" : "/");
  }, [page]);
  useEffect(() => {
    if (page === "History" || (!canManage && !busy))
      void api("/api/conversations")
        .then((r) => r.json())
        .then((d) => setHistory(d.conversations || []))
        .catch(() => setHistory([]));
  }, [page, user, canManage, busy]);
  useEffect(() => {
    if (page === "Assistant") end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);
  function notify(message: string) {
    setToast(message);
    setTimeout(() => setToast(""), 3200);
  }
  async function logout() {
    const response = await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (response?.ok) window.location.replace("/");
    else notify("Could not sign out. Please retry.");
  }
  async function send(text = query, riskCheck = false, review?: string) {
    const prompt = text.trim();
    if (!prompt || busy || uploading) return;
    const ids = canManage ? selected ? [selected] : [] : attachments;
    if (!ids.length && health !== undefined && !health?.ai.available) return notify("Choose a document to search.");
    const next = [...messages, { role: "user" as const, content: prompt }];
    setMessages(next);
    setQuery("");
    const controller = new AbortController();
    chatRequest.current = controller;
    setBusy(true);
    try {
      const r = await api("/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json", accept: "application/x-ndjson" },
        body: JSON.stringify({
          message: prompt,
          documentIds: ids, riskCheck, review,
          ...(conversationId ? { conversationId } : {}),
        }),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw Error(data.error || "Request failed. Please retry.");
      }
      let text = "";
      for await (const event of readJsonLines<ChatEvent>(r)) {
        if (controller.signal.aborted) return;
        if ("error" in event){failure("chat");throw Error(event.error);}
        if ("delta" in event) {
          text += event.delta;
          setMessages([...next, { role: "assistant", content: text }]);
        } else {
          setConversationId(event.conversationId);
          if(event.answer.startsWith("Local model unavailable."))failure("chat");
          setMessages([...next, { role: "assistant", content: event.answer, sources: event.sources }]);
          return;
        }
      }
      failure("chat");throw Error("Response interrupted. Please retry.");
    } catch (e) {
      if (controller.signal.aborted) {
        setMessages(messages);
        setQuery(prompt);
      } else {
        setMessages([...next, {
          role: "assistant",
          content: e instanceof Error ? e.message : "Could not reach Axiom service.",
        }]);
      }
    } finally {
      chatRequest.current = null;
      setBusy(false);
    }
  }
  async function upload(fileToUpload?: File | string, onReviewUpload?: (id:number)=>void) {
    if (!fileToUpload || uploading) return;
    setUploading(true);
    const form = new FormData();
    if(typeof fileToUpload==="string") form.append("url",fileToUpload);
    else form.append("file", fileToUpload);
    try {
      const r = await api("/api/documents", { method: "POST", body: form });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (onReviewUpload) onReviewUpload(d.document.id);
      else if (!canManage) attach(old => [...old, d.document.id].slice(0,5));
      setSelected(d.document.id);
      await loadWorkspace();
      if (canManage && page === "Overview" && !maProcess.isRunning) openReview(d.document.id);
      notify(d.document.scanned ? "OCR processed "+d.document.scanned+" page(s). Check names and numbers." : "Document added to the vault");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Upload failed");
    }
    setUploading(false);
    if (file.current) file.current.value = "";
  }
  async function removeDocument(id: number) {
    if (!window.confirm(canManage ? "Delete this document and its associated reviews?" : "Delete this document? Saved conversations retain their answers and excerpts.")) return;
    const r = await api("/api/documents/" + id, { method: "DELETE" });
    if (r.ok) {
      setDocs(docs.filter((d) => d.id !== id));
      attach(old => old.filter(n => n !== id));
      if (selected === id) setSelected(undefined);
      if (reviewDoc === id) setReviewDoc(undefined);
      await loadWorkspace();
    } else notify("Unable to delete this document.");
  }
  async function createMatter(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/matters", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: matterName, clientLabel: matterClient }),
    });
    const d = await r.json();
    if (!r.ok) return notify(d.error || "Could not create matter");
    setMatterName("");
    setMatterClient("");
    await loadWorkspace();
    notify("Diligence matter created");
  }
  async function changeMatterStatus(m: any) {
    const status = m.status === "open" ? "closed" : "open";
    const r = await api("/api/matters/" + m.id, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (r.ok)
      setMatters(matters.map((x) => (x.id === m.id ? { ...x, status } : x)));
    else notify("Could not update matter status");
  }
  async function sendFeedback(e: React.FormEvent) {
    e.preventDefault();
    setFeedbackBusy(true);
    setFeedbackError("");
    try {
      const r = await api("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: feedbackText }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Feedback could not be saved");
      setFeedbackText("");
      setFeedbackSent(true);
    } catch (e) {
      setFeedbackError(
        e instanceof Error ? e.message : "Feedback could not be saved",
      );
    } finally {
      setFeedbackBusy(false);
    }
  }
  async function openConversation(id: string) {
    if (busy || openingChat) return notify("Finish or stop the current answer first.");
    setOpeningChat(true);
    try {
      const r = await api("/api/conversations/" + id);
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (!canManage) {
        attach((JSON.parse(d.conversation.attached_ids || "[]") as number[]).filter(n => docs.some(doc => doc.id === n)));
        setQuery("");
      }
      setConversationId(id);
      setMessages(
        d.messages.map((m: any) => ({ role: m.role, content: m.content, sources: m.sources })),
      );
      setPage("Assistant");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not open conversation");
    } finally { setOpeningChat(false); }
  }
  function navigate(label: string) {
    if (label === "Contract review") setHasReviewed(true);
    setPage(label);
    setMobile(false);
  }
  function openReview(id: number) {
    if (maProcess.isRunning) return notify("Finish the current review before opening another contract.");
    setReviewDoc(id);
    navigate("Contract review");
  }
  const openMatters = matters.filter((matter) => matter.status === "open");
  function askDocument(id: number) {
    if (busy) return;
    setSelected(id);
    setConversationId("");
    setQuery("");
    setMessages([]);
    navigate("Assistant");
    requestAnimationFrame(() => input.current?.focus());
  }
  if (!canManage) return <Suspense fallback={<div className="opening"><LoaderCircle className="spin"/>Opening…</div>}><MemberChat api={api} email={user.email} demo={user.workspaceSlug === "axiom-preview"}
    docs={docs} selected={attachments} select={attach} history={history} active={conversationId}
    messages={messages} query={query} setQuery={setQuery} busy={busy} uploading={uploading}
    loading={loading || openingChat} failed={loadError} retry={loadWorkspace} toast={toast}
    upload={upload} remove={removeDocument} logout={logout} open={openConversation}
    ready={health?.ai.available} send={(riskCheck, review) => void send(query, riskCheck, review)} stop={() => chatRequest.current?.abort()}
    reset={() => {setConversationId(""); setMessages([]); attach([]); setQuery("");}} /></Suspense>;
  const pageName = (label: string) => label === "Overview" ? "Review overview" : label === "Admin portal" ? "Admin dashboard" : label;
  return (
    <div className="workspace-shell">
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <div className="side-brand">
          <button className="brand-lockup" onClick={() => navigate("Admin portal")}><Wordmark /></button>
        </div>
        <nav className="side-nav screenshot-nav" aria-label="Main navigation">
          {sections.map(([title, items]) => (
            <div className="nav-section" key={title}>
              <span className="side-label">{title}</span>
              {items.map(([label, Icon]) => (label === "Admin portal" && !canManage) ? null : (
                <button key={label} className={"side-link " + (page === label ? "selected" : "")}
                  aria-current={page === label ? "page" : undefined} onClick={() => navigate(label)}>
                  <Icon size={17} />{pageName(label)}
                  {((label === "Contract review" && maProcess.isRunning) || (label === "Assistant" && busy)) &&
                    <LoaderCircle size={14} className="spin" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <button
          className="profile"
          onClick={() => void logout()}
          aria-label="Sign out" title="Sign out"
        >
          <span className="profile-avatar">
            {user.email?.slice(0, 2).toUpperCase()}
          </span>
          <span className="profile-copy">
            <b>{user.email}</b>
            <small>{user.role || "owner"}</small>
          </span>
          <LogOut size={17} />
        </button>
      </aside>
      {mobile && <button className="scrim" onClick={() => setMobile(false)} />}
      <main className="main-area" ref={main}>
        <header className="topbar">
          <div className="top-title">
            <button
              className="mobile menu-button"
              onClick={() => setMobile(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1><span>{user.workspaceSlug}</span><ChevronRight size={15} />{pageName(page)}</h1>
          </div>
          <div className="top-actions">
            {maProcess.isRunning && <button className="outline-button" onClick={() => navigate("Contract review")}><LoaderCircle className="spin" size={14} />Reviewing</button>}
            <button className="ai-indicator" onClick={() => navigate("Settings")} title="View local AI settings">
              <span className={"ai-light" + (health?.ai.available ? " ready" : "")} />
              {health === undefined ? "Checking AI" : health?.ai.available ? "Local AI ready" : "Local search"}
            </button>
            <button className="dark-button ask-button" aria-label="Ask Axiom" onClick={() => navigate("Assistant")}>
              <Sparkles size={15} />Ask Axiom
            </button>
          </div>
        </header>
        <input ref={file} type="file" hidden accept=".txt,.md,.pdf,.docx" disabled={uploading}
          onChange={(e) => void upload(e.target.files?.[0])} />
        {user.workspaceSlug === "axiom-preview" && (page === "Documents" || page === "Overview" || page === "Assistant") &&
          <div className="preview-note">Shared demo · Use sample documents only. Create a workspace for private files.</div>}
        {loadError && <div role="alert" className="load-error">Workspace data unavailable. <button className="outline-button" onClick={() => void loadWorkspace()}>Retry</button></div>}
        {uploading && <div role="status" className="opening"><LoaderCircle className="spin" size={16} />Processing upload…</div>}
        <Suspense fallback={<div className="opening"><LoaderCircle className="spin" />Opening…</div>}>
          {hasReviewed && (
            <section className="page-content" hidden={page !== "Contract review"}>
              <MaReviewPanel documents={docs} api={api} documentId={reviewDoc || docs[0]?.id || 0}
                onDocumentChange={setReviewDoc} aiAvailable={!!health?.ai.available}
                onOpenDocuments={() => navigate("Documents")} onRunningChange={handleMaRunningChange} />
            </section>
          )}
          {page === "Research Benchmark" && <section className="page-content">
            <ResearchBenchmarkPanel api={api} onNavigateToDiligence={() => navigate("Contract review")} onRefreshDocs={() => void loadWorkspace()} />
          </section>}
          {page === "Project Defense" && <section className="page-content">
            <ProjectDefensePanel onNavigateToDiligence={() => navigate("Contract review")} onNavigateToBenchmark={() => navigate("Research Benchmark")} />
          </section>}
        {page === "Overview" ? (
          <UserDashboard documents={docs} matters={openMatters} loading={loading} failed={loadError}
            busy={busy} uploading={uploading} chooseFile={() => file.current?.click()}
            upload={upload} review={openReview} ask={askDocument} navigate={navigate} />
        ) : page === "Assistant" ? (
          <section className="assistant-page">
            <div className="assistant-inner">
              {messages.length === 0 ? (
                <>
                  <div className="eyebrow">
                    <Sparkles size={14} /> AXIOM LEGAL ASSISTANT
                  </div>
                  <h2>What are we working on today?</h2>
                  <p className="assistant-intro">
                    {health?.ai.available ? "Ask a question or start from a focused legal task." : "Local search mode. Add a document and enter keywords to find matching passages."}
                  </p>
                  {health?.ai.available ? <div className="starter-grid">
                    {starters.map(([title, desc, prompt, Icon]) => (
                      <button
                        key={title}
                        className="starter-card"
                        onClick={() => {
                          setQuery(prompt);
                          input.current?.focus();
                        }}
                      >
                        <Icon size={18} />
                        <b>{title}</b>
                        <span>{desc}</span>
                      </button>
                    ))}
                  </div> : <button className="outline-button browse-docs" onClick={() => navigate("Documents")}>Choose from documents</button>}
                </>
              ) : (
                <div className="thread">
                  <div className="thread-heading">
                    <div>
                      <small>AXIOM LEGAL ASSISTANT</small>
                      <h2>Working session</h2>
                    </div>
                    <button
                      className="outline-button"
                      disabled={busy}
                      onClick={() => {
                        setMessages([]);
                        setConversationId("");
                      }}
                    >
                      <Plus size={14} />
                      New session
                    </button>
                  </div>
                  {messages.map((m, i) => (
                    <article className={"message " + m.role} key={i}>
                      <div className="message-avatar">
                        {m.role === "assistant" ? "A" : "You"}
                      </div>
                      <div>
                        <b>{m.role === "assistant" ? "Axiom" : "You"}</b>
                        <p>{m.content}</p>
                        {m.sources && m.sources.length > 0 && (
                          <div className="source-list">
                            <b>References</b>
                            {m.sources.map((source, j) => (
                              <span key={j}>{source.label}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                  {busy && (
                    <div className="typing">
                      <LoaderCircle className="spin" size={15} />
                      {messages.at(-1)?.role === "assistant" ? "Generating…" : "Waiting for local AI…"}
                      <button className="outline-button" onClick={() => chatRequest.current?.abort()}>Stop</button>
                    </div>
                  )}
                  <div ref={end} />
                </div>
              )}
              <div className="composer">
                <textarea
                  ref={input}
                  rows={3}
                  disabled={busy}
                  maxLength={8000}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder={health?.ai.available ? "Ask Axiom a legal question…" : "Search for terms, e.g. assignment or termination…"}
                />
                <div className="composer-tools">
                  <button disabled={busy} onClick={() => file.current?.click()}>
                    <Plus size={14} />
                    Add context
                  </button>
                  {selected && docs.find((d) => d.id === selected) && (
                    <button
                      disabled={busy} className="selected-doc"
                      onClick={() => setSelected(undefined)}
                    >
                      <FileText size={13} />
                      {docs.find((d) => d.id === selected)?.name}
                      <X size={12} />
                    </button>
                  )}
                  <span className="private-note">
                    <ShieldCheck size={13} />
                    {user.workspaceSlug === "axiom-preview" ? "Shared demo" : "Private workspace"}
                  </span>
                  <button
                    className="send-button"
                    aria-label="Send" disabled={!query.trim() || busy || uploading || (!selected && health !== undefined && !health?.ai.available)}
                    onClick={() => void send()}
                  >
                    <ArrowRight size={17} />
                  </button>
                </div>
              </div>
              <p className="disclaimer">
                Axiom can make mistakes. Verify legal authorities before relying
                on an answer.
              </p>
            </div>
          </section>
        ) : page === "Documents" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">LOCAL VAULT</span>
                <h2>Documents</h2>
                <p>Encrypted documents available to this workspace.</p>
              </div>
              <button
                className="dark-button"
                onClick={() => file.current?.click()}
              >
                <Upload size={14} />
                Upload document
              </button>
            </div>
            <div className="table-card">
              <div className="table-head">
                <b>Workspace documents</b>
                <span>
                  {docs.length} FILE{docs.length === 1 ? "" : "S"}
                </span>
              </div>
              {docs.length ? (
                docs.map((d) => (
                  <div className="document-row" key={d.id}>
                    <span className="doc-icon">
                      <FileText size={17} />
                    </span>
                    <div className="doc-details">
                      <b>{d.name}</b>
                      <small>
                        {d.size < 1024 ? d.size + " B" : Math.round(d.size / 1024) + " KB"} · Added{" "}
                        {new Date(d.created_at).toLocaleDateString()}
                      </small>
                    </div>
                    <button className="outline-button" onClick={() => openReview(d.id)}>Review</button>
                    <button
                      className="outline-button"
                      disabled={busy}
                      onClick={() => askDocument(d.id)}
                    >
                      <Sparkles size={14} />
                      Ask
                    </button>
                    <button
                      className="icon-button"
                      onClick={() => void removeDocument(d.id)}
                      aria-label={"Delete " + d.name}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <Database size={25} />
                  <b>Your vault is empty</b>
                  <span>
                    Upload a PDF, DOCX, TXT, or Markdown file to get started.
                  </span>
                  <button
                    className="outline-button"
                    onClick={() => file.current?.click()}
                  >
                    <Upload size={14} />
                    Upload document
                  </button>
                </div>
              )}
            </div>
          </section>
        ) : page === "Matters" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">DILIGENCE PIPELINE</span>
                <h2>Matters</h2>
                <p>Track workspace diligence matters.</p>
              </div>
            </div>
            <form className="create-matter" onSubmit={createMatter}>
              <input
                required
                minLength={2}
                maxLength={160}
                placeholder="Matter or transaction name"
                value={matterName}
                onChange={(e) => setMatterName(e.target.value)}
              />
              <input
                maxLength={120}
                placeholder="Client label (optional)"
                value={matterClient}
                onChange={(e) => setMatterClient(e.target.value)}
              />
              <button className="dark-button">
                <Plus size={14} />
                New Diligence
              </button>
            </form>
            <div className="table-card">
              {matters.length ? (
                matters.map((m) => (
                  <div className="document-row" key={m.id}>
                    <span className="doc-icon">
                      <BriefcaseBusiness size={17} />
                    </span>
                    <div className="doc-details">
                      <b>{m.name}</b>
                      <small>
                        {m.client_label || "No client label"} ·{" "}
                        {new Date(m.created_at).toLocaleDateString()}
                      </small>
                    </div>
                    <span className="status-tag">{m.status}</span>
                    <button
                      className="outline-button small-action"
                      onClick={() => void changeMatterStatus(m)}
                    >
                      {m.status === "open" ? "Close matter" : "Reopen matter"}
                    </button>
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <BriefcaseBusiness size={25} />
                  <b>No matters yet</b>
                  <span>Create a matter to begin organizing your work.</span>
                </div>
              )}
            </div>
          </section>
        ) : page === "History" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">YOUR WORK</span>
                <h2>History</h2>
                <p>Your saved assistant conversations.</p>
              </div>
            </div>
            <div className="table-card">
              {history.length ? (
                history.map((h) => (
                  <button
                    className="document-row history-row"
                    key={h.id}
                    onClick={() => void openConversation(h.id)}
                  >
                    <span className="doc-icon">
                      <MessageSquareText size={17} />
                    </span>
                    <div className="doc-details">
                      <b>{h.title}</b>
                      <small>{new Date(h.updated_at).toLocaleString()}</small>
                    </div>
                    <ArrowRight size={15} />
                  </button>
                ))
              ) : (
                <div className="empty-state">
                  <History size={24} />
                  <b>No saved conversations</b>
                  <span>
                    Your assistant sessions will appear here after a response is
                    generated.
                  </span>
                </div>
              )}
            </div>
          </section>
        ) : page === "Legal research" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">OFFICIAL STARTING POINTS</span>
                <h2>Legal research</h2>
                <p>
                  External court and legislation sources are not fetched or
                  verified by Axiom.
                </p>
              </div>
            </div>
            <div className="source-grid">
              {[
                [
                  "India Code",
                  "Central and state legislation",
                  "https://www.indiacode.nic.in/",
                ],
                [
                  "Supreme Court of India",
                  "Judgments, orders, and cause lists",
                  "https://www.sci.gov.in/",
                ],
                [
                  "eCourts Services",
                  "Case information services",
                  "https://ecourts.gov.in/",
                ],
              ].map(([title, description, url]) => (
                <a key={title} href={url} target="_blank" rel="noreferrer">
                  <BookOpen size={18} />
                  <b>{title}</b>
                  <span>{description}</span>
                  <ArrowRight size={14} />
                </a>
              ))}
            </div>
          </section>
        ) : page === "Knowledge base" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">KNOWLEDGE MANAGEMENT</span>
                <h2>Knowledge base</h2>
                <p>Reference material available to your legal workspace.</p>
              </div>
            </div>
            <div className="knowledge-grid">
              <article className="knowledge-card">
                <div className="knowledge-icon">
                  <Library size={19} />
                </div>
                <span className="card-kicker">LOCAL DOCUMENT COLLECTION</span>
                <strong>
                  {docs.length} document{docs.length === 1 ? "" : "s"} in your
                  vault
                </strong>
                <p>
                  Documents are stored in your workspace and may sync to Nhost. Select a document in
                  the Assistant to retrieve relevant excerpts for a question.
                </p>
                <button
                  className="dark-button"
                  onClick={() => navigate("Documents")}
                >
                  Open Vault
                  <ArrowRight size={14} />
                </button>
              </article>
              <article className="knowledge-card">
                <div className="knowledge-icon">
                  <BookOpen size={19} />
                </div>
                <span className="card-kicker">OFFICIAL LEGAL SOURCES</span>
                <strong>Research with primary sources</strong>
                <p>
                  Axiom links to official Indian legal portals. It does not
                  crawl or verify external decisions in this release.
                </p>
                <button
                  className="outline-button"
                  onClick={() => navigate("Legal research")}
                >
                  View source links
                  <ArrowRight size={14} />
                </button>
              </article>
            </div>
          </section>
        ) : page === "Admin portal" && (user.role === "owner" || user.role === "admin") ? (
          <WorkspaceAdminPanel api={api} role={user.role} workspaceSlug={user.workspaceSlug} userId={Number(user.id)} />
        ) : page === "Settings" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">WORKSPACE TOOLS</span>
                <h2>Settings</h2>
                <p>Workspace identity, privacy, and local AI status.</p>
              </div>
            </div>
            <div className="settings-grid">
              <article className="settings-card">
                <span className="card-kicker">YOUR ACCOUNT</span>
                <div className="setting-row">
                  <span>Email</span>
                  <b>{user.email}</b>
                </div>
                <div className="setting-row">
                  <span>Workspace ID</span>
                  <b>{user.workspaceSlug}</b>
                </div>
                <div className="setting-row">
                  <span>Role</span>
                  <b className="role-tag">{user.role}</b>
                </div>
                <button
                  className="outline-button"
                  onClick={() => void logout()}
                >
                  Sign out
                </button>
              </article>
              <article className="settings-card">
                <span className="card-kicker">LOCAL AI</span>
                <div className="setting-status">
                  <span
                    className={
                      "status-dot " + (health?.ai.online ? "live" : "")
                    }
                  />
                  <b>
                    {!health
                      ? "Ollama Status Unknown"
                      : health.ai.available
                        ? "Ollama Ready"
                        : health.ai.online
                          ? "Ollama Online"
                          : "Ollama Offline"}
                  </b>
                </div>
                <p>
                  {!health
                    ? "Unable to check Ollama status. Refresh the workspace and retry."
                    : health.ai.available
                      ? `Model ${health.ai.model} is available to this workspace.`
                      : health.ai.online
                        ? `Ollama is running, but model ${health.ai.model} is not installed. Run ollama pull ${health.ai.model} in a terminal to enable chat and workflows.`
                        : "Could not connect to Ollama. Start Ollama and verify its configured address to enable chat and workflows."}
                </p>
                <div className="setting-note">
                  <LockKeyhole size={15} />
                  Document text and conversation content are encrypted before
                  storage.
                </div>
              </article>
            </div>
          </section>
        ) : page === "Help & feedback" ? (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <span className="eyebrow">WORKSPACE TOOLS</span>
                <h2>Help &amp; feedback</h2>
                <p>
                  Find a workflow or send private feedback to the workspace
                  owner.
                </p>
              </div>
            </div>
            <div className="settings-grid">
              <article className="settings-card">
                <span className="card-kicker">QUICK HELP</span>
                <p>
                  Open Documents to upload a PDF, DOCX, TXT or Markdown file.
                  Choose Review, select a perspective, then run a quick scan.
                  Resolve any flagged clauses to generate the report.
                </p>
                <button className="outline-button" onClick={() => navigate("Documents")}>
                  <FileText size={14} />
                  Open documents
                </button>
              </article>
              <form
                className="settings-card feedback-form"
                onSubmit={sendFeedback}
              >
                <span className="card-kicker">{user.workspaceSlug === "axiom-preview" ? "SHARED DEMO FEEDBACK" : "PRIVATE WORKSPACE FEEDBACK"}</span>
                <label>
                  Your feedback
                  <textarea
                    required
                    minLength={5}
                    maxLength={3000}
                    rows={5}
                    value={feedbackText}
                    onChange={(e) => {
                      setFeedbackText(e.target.value);
                      setFeedbackSent(false);
                    }}
                    placeholder="Tell us what is confusing or what should improve…"
                  />
                </label>
                {feedbackError && (
                  <p className="ma-error" role="alert">
                    {feedbackError}
                  </p>
                )}
                {feedbackSent && (
                  <p className="feedback-success" role="status">
                    Feedback saved securely in this workspace.
                  </p>
                )}
                <button
                  className="dark-button"
                  disabled={feedbackBusy || feedbackText.trim().length < 5}
                >
                  {feedbackBusy ? (
                    <LoaderCircle className="spin" size={14} />
                  ) : (
                    <ArrowRight size={14} />
                  )}{" "}
                  {feedbackBusy ? "Saving…" : "Send feedback"}
                </button>
              </form>
            </div>
            <p className="ma-privacy-note">
              Feedback is encrypted and included in workspace sync when enabled.
            </p>
          </section>
        ) : null}
        </Suspense>
      </main>
      {toast && (
        <div className="toast">
          <Check size={15} />
          {toast}
        </div>
      )}
    </div>
  );
}
