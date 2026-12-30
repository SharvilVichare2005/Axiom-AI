import {AxiomMark,ContourWelcome} from "./AxiomMark"
import Markdown from "react-markdown"
import gfm from "remark-gfm"
import { ClipboardPaste } from "lucide-react";
import { TimeMachine } from "./TimeMachine";
import {ReportHistory} from "../device/ReportHistory";
import { History } from "lucide-react";

import {failure} from "./FailureHelp";
import { ClientReport } from "./ClientReport";
import { FileDownload } from "./FileDownload";
import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Building2, HardHat, ScanText, ArrowUp, Check, FileText, Files, GitCompareArrows, LoaderCircle, LogOut, Menu, MessageSquare, Paperclip, Plus, Search, ShieldAlert, Sparkles, Square, Trash2, X } from "lucide-react";
import { Wordmark } from "./PortalAccess";
import "./MemberChat.css";
import { ReportStage, needsReview } from "./ReportStage";

import { tools, stages, type Mode } from "../../shared/reviews";
import { readJsonLines } from "../../shared/ndjson";

type Props = {
  adminView?:(open:()=>void)=>React.ReactNode;
  device?:{connected?:boolean;label:string;controls:(locked:boolean,attach:(id:number)=>void,review:boolean)=>React.ReactNode};
  api:(path:string,init?:RequestInit)=>Promise<Response>;
  email: string; demo: boolean; busy: boolean; uploading: boolean; loading: boolean; failed: boolean;
  docs: { id:number; source?:string; name:string }[]; selected: number[]; select: (ids:number[]) => void;
  history: { id:string; title:string }[]; active:string;
  messages: { role:string; content:string; sources?: { label:string; excerpt?:string }[] }[];
  query: string; setQuery: (value:string)=>void; toast:string; ready?:boolean;
  upload:(file:File | string,onReviewUpload?:(id:number)=>void)=>void; remove:(id:number)=>void; open:(id:string)=>void;
  reset:()=>void; retry:()=>void; logout:()=>void; send:(riskCheck:boolean, review?:string)=>void; stop:()=>void;
};

const icons=[ScanText,Building2,HardHat,GitCompareArrows];
function Blueprint({index}:{index:number}) {
  return <svg viewBox="0 0 200 72" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2">
    {index===0 ? <>
      {[[15,36],[58,13],[101,25],[144,44]].map(([x,y])=><g key={x} transform={"translate("+x+" "+y+")"}>
        <path d="M0 72V0L24 -10 43 0V72M24 -10V72"/>
        {Array.from({length:8},(_,i)=><path key={i} transform={"translate(0 "+i*8+")"} d="M0 7L24 -3 43 7"/>)}
      </g>)}
    </> : index===1 ? <>
      <path d="M54 72V20L66 2 78 20V72M54 20L78 38 54 56 78 72M78 20L54 38 78 56 54 72M14 20H180L164 13H14ZM14 13L66 2 164 13M143 20V44M137 44H149V50H137ZM143 50L117 62H169L143 50M110 62H176V68H110Z"/>
      {Array.from({length:10},(_,i)=><path key={i} transform={"translate("+i*14+" 0)"} d="M15 20l7 -7 7 7"/>)}
    </> : Array.from({length:13},(_,i)=><path key={i} d={"M4 "+(12+i*4)+" C94 "+(12+i*4)+" 106 "+(60-i*4)+" 196 "+(60-i*4)}/>)}
  </svg>;
}

const actions = [
  [FileText,"Summarize","Summarize the attached document. Identify the parties, purpose, obligations and key dates. Cite the relevant passages."],
  [ShieldAlert,"Find risks","Check the attached terms for liability, penalties, termination, assignment and payment risks. Cite each concern and suggest questions to ask."],
  [GitCompareArrows,"Compare files","Compare the attached documents on fees, obligations, deadlines, liability and termination. Show differences with citations from each file."],
] as const;

export default function MemberChat(chat: Props) {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [minimum, setMinimum] = useState(0);
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{
    if(!expanded) return;
    const restore=(event:KeyboardEvent)=>{
      if(event.key==="Escape" && !dialog.current?.open) setExpanded(false);
    };
    window.addEventListener("keydown",restore);
    return ()=>window.removeEventListener("keydown",restore);
  },[expanded]);
  const [mode,setMode]=useState<Mode | "timeline">();
  const review=tools.find(t=>t.key===mode);
  const [files,setFiles]=useState<Partial<Record<Mode | "timeline",number[]>>>({});
  const selected=mode?(files[mode]||[]).filter(id=>chat.docs.some(d=>d.id===id)):chat.selected;
  const select=(ids:number[])=>{ if(mode==="timeline") ids=ids.slice(-1);
    if(mode) setFiles(old=>({...old,[mode]:ids})); else chat.select(ids); };
  const p={...chat,selected,select};
  const [jobs,setJobs]=useState<Partial<Record<Mode,boolean>>>({})
  const [rail,fold]=useState(()=>localStorage.getItem("axiom-rail")==="1")
  const working=!!review&&!!jobs[review.key]
  const anyReview=Object.values(jobs).some(Boolean)
  const timelineId=files.timeline?.find(id=>chat.docs.some(d=>d.id===id))
  const pasteDialog = useRef<HTMLDialogElement>(null);
  const [agreement,setAgreement] = useState("");
  const [title,setTitle] = useState("");
  const linkOnly = /^(?:https?:\/\/|www\.)\S+$/i.test(agreement.trim());
  function attachAgreement() {
    if (locked || !agreement.trim() || selected.length>=5) return;
    const name = title.trim().replace(/[^\p{L}\p{N} _-]/gu,"").slice(0,100) || "Pasted agreement";
    const document = linkOnly ? agreement.trim().replace(/^www[.]/i,"https://www.") : new File([agreement.trim()],name+".txt",{type:"text/plain"});
    pasteDialog.current?.close();
    p.upload(document,id=>{
      select([...selected,id]);
      setAgreement("");
      setTitle("");
    });
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const locked = working || (!mode && p.busy) || p.loading || p.uploading;
  const matches = p.docs.filter(d=>d.name.toLowerCase().includes(search.toLowerCase()));
  const [admin,showAdmin]=useState(!!chat.adminView)
  const chatting = p.messages.length > 0;
  useEffect(()=>{
    const el=thread.current;
    if (!el||mode||admin) return
    const last=el.querySelector<HTMLElement>(".mc-msg:last-of-type")
    if(last&&p.messages.at(-1)?.role==="assistant")el.scrollTop+=last.getBoundingClientRect().top-el.getBoundingClientRect().top-10
    else el.scrollTop=el.scrollHeight;
  },[p.messages,mode,admin]);
  const [saved,setSaved]=useState<{id:string;filename:string;created_at:string}[]>([]);
  const [archiveError,setArchiveError]=useState(false);
  const pasteButton = <button disabled={locked || selected.length>=5} onClick={()=>pasteDialog.current?.showModal()}>
    <ClipboardPaste size={16}/>{p.device&&!p.device.connected?"Paste text":"Paste text or URL"}
  </button>;
  function library() {
    setArchiveError(false);
    void p.api("/api/member-review/reports").then(r=>{if(!r.ok)throw Error();return r.json()}).then(setSaved).catch(()=>setArchiveError(true));
    setMenu(false);
    setSearch("");
    dialog.current?.showModal();
  }
  function toggle(id:number) {
    p.select(p.selected.includes(id) ? p.selected.filter(n=>n!==id) : [...p.selected,id]);
  }
  function newChat() {
    p.reset();setMode(undefined);
    setMenu(false);
    setMinimum(0);
    input.current?.focus();
  }
  const needsFiles = p.selected.length < minimum || (p.ready===false && !p.selected.length);
  function submit() {
    if (needsFiles) return p.docs.length ? library() : file.current?.click();
    if (!locked && p.query.trim()) {p.send(p.query === actions[1][2]); setMinimum(0);}
  }

  const [intro,replay]=useState(0)
  useEffect(()=>{
    if(!intro)return
    const timer=setTimeout(()=>replay(0),3200)
    return ()=>clearTimeout(timer)
  },[intro])
  function navigate(target?:typeof mode){
    showAdmin(false);setMenu(false);setExpanded(false);setMode(target)
  }
  return <div className={chat.device?.connected?"axiom-shell":undefined}>
    {chat.device?.connected&&<nav className="axiom-top" aria-label="Workspace shortcuts">
      <Wordmark/>
      <button onClick={()=>replay(n=>n+1)}>Replay intro</button>
      <button aria-pressed={!admin&&!mode&&!chatting} onClick={()=>{navigate();requestAnimationFrame(()=>document.querySelector(".mc-main")?.scrollTo(0,0))}}>Workspace</button>
      <button aria-pressed={!admin&&!!review} onClick={()=>navigate("full")}>Agent review{anyReview?" �":""}</button>
      <button aria-pressed={!admin&&!mode&&chatting} onClick={()=>{navigate();requestAnimationFrame(()=>input.current?.focus())}}>AI chat{p.busy?" �":""}</button>
      <button disabled={locked||selected.length>=5} onClick={()=>{showAdmin(false);setMenu(false);file.current?.click()}}>Upload</button>
      <button aria-pressed={!admin&&mode==="timeline"} onClick={()=>navigate("timeline")}>Time Machine</button>
      <ReportHistory locked={false} closeMenu={()=>setMenu(false)}/>
      {chat.adminView&&<button aria-pressed={admin} onClick={()=>{setMenu(false);showAdmin(true)}}>Admin</button>}
    </nav>}
    {intro>0&&<ContourWelcome key={intro}/>}
    {admin&&chat.adminView?.(()=>navigate())}
    <div style={admin?{display:"none"}:undefined} className={"mc"+(expanded?" mc-expanded":"")+(rail?" mc-rail":"")}>
    {menu && <button className="mc-mask" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <aside className={"mc-side"+(menu?" visible":"")}>
      <Wordmark/>
      <button className="rail-toggle" title={rail?"Expand sidebar":"Collapse sidebar"} aria-label={rail?"Expand sidebar":"Collapse sidebar"} onClick={()=>{localStorage.setItem("axiom-rail",rail?"0":"1");fold(!rail)}}><Menu size={18}/>{rail?"":"Collapse sidebar"}</button>
      <button title="Axiom AI Chat" className={!mode?"active":""} onClick={()=>{setMode(undefined);setMenu(false);}}><AxiomMark size={26}/>Axiom AI Chat</button>
      <h3>Document reviews</h3>
      {tools.map((t,i)=>{const Icon=icons[i];return <button title={t.name} key={t.key} className={mode===t.key?"active":""} onClick={()=>{setMode(t.key);setMenu(false);}}><Icon size={18}/>{t.name}</button>})}
      {p.device?.connected&&<ReportHistory locked={false} closeMenu={()=>setMenu(false)}/>}
      <h3>Intelligence</h3>
      <button title="Legal Time Machine" className={mode==="timeline"?"active":""} onClick={()=>{setMode("timeline");setMenu(false);}}>
        <History size={18}/>Legal Time Machine
      </button>
      <hr/>
      <button title="New chat" className="mc-new" onClick={newChat} disabled={p.busy||p.uploading}><Plus size={18}/>New chat</button>
      <button title="My documents" onClick={library} disabled={locked}><Files size={18}/>{p.device?.connected?"Past documents":"My documents"} <small>{p.docs.length}</small></button>
      <h3>Recent chats</h3>
      <nav>{p.history.map(h=><button key={h.id} title={h.title} className={p.active===h.id?"active":""} disabled={p.busy||p.uploading}
        onClick={()=>{setMenu(false);setMinimum(0);setMode(undefined);p.open(h.id);}}><MessageSquare size={15}/><span>{h.title}</span></button>)}
        {!p.history.length && <p>Your conversations will appear here.</p>}
      </nav>
      <footer><span>{p.email[0].toUpperCase()}</span><b title={p.email}>{p.email}</b>
        <button title={p.device&&!p.device.connected?"Clear session":"Sign out"} aria-label={p.device&&!p.device.connected?"Clear session":"Sign out"} onClick={p.logout}><LogOut size={17}/></button>
      </footer>
    </aside>
    <main className={"mc-main"+(mode?" mc-review":"")+(chatting&&!mode?" chatting":"")}>
      <header><button className="mc-menu" aria-label="Open navigation" onClick={()=>setMenu(true)}><Menu size={19}/></button>
        <AxiomMark size={26}/>{mode==="timeline"?"Legal Time Machine":review?.name || "Axiom AI Chat"}
        <span>{p.device?.label ?? (p.demo ? "Shared demo · Sample files only" : p.ready===false ? "Document search" : mode==="timeline"?"Scenario lab":mode?"4 agents":"Legal assistant")}</span>
        {mode && <button className="mc-expand" aria-pressed={expanded}
          aria-label={expanded?"Restore sidebar":"Expand report"} title={expanded?"Restore sidebar (Esc)":"Expand report"}
          onClick={()=>setExpanded(value=>!value)}>
          {expanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}
          <b>{expanded?"Exit full screen":"Full screen"}</b>
        </button>}
      </header>
      {p.device?.controls(locked||anyReview||p.busy,id=>select([...selected,id]),!!mode)}
      <div hidden={mode!=="timeline"}><section className="mr twin">
        <div className="mr-title"><div><small>AXIOM AI / INTELLIGENCE</small><h1>Legal Time Machine</h1>
          <p>Trace a missed payment through your agreement and compare possible changes.</p></div><Blueprint index={2}/></div>
        <div className="mr-panel">
          <strong>{p.docs.find(d=>d.id===selected[0])?.name || "Choose one agreement"}</strong>
          <div className="mr-tools">
            <button className={p.uploading?"ax-processing":""} disabled={locked} onClick={()=>file.current?.click()}><Paperclip size={16}/>{p.uploading?"Uploading...":"Upload"}</button>
            {pasteButton}
            <button disabled={locked} onClick={library}><Files size={16}/>My files</button>
          </div>
        </div>
        {timelineId && <TimeMachine key={timelineId} id={timelineId} api={p.api}/>}
      </section></div>
      {tools.map(tool=>{
        const ids=(files[tool.key]||[]).filter(id=>chat.docs.some(d=>d.id===id))
        if(mode!==tool.key&&!ids.length)return null
        return <div key={tool.key} hidden={mode!==tool.key}><ReviewPage key={ids.join(",")} pasteButton={pasteButton} p={{...p,selected:ids}} tool={tool} locked={locked} working={!!jobs[tool.key]} setWorking={value=>setJobs(old=>({...old,[tool.key]:value}))} library={library} upload={()=>file.current?.click()} toggle={toggle}/></div>
      })}
      {!mode&&<>{chatting ? <div className="mc-thread" ref={thread}>
        {p.messages.map((m,i)=><article key={i} className={"mc-msg "+m.role}>
          {m.role==="assistant" && <b><AxiomMark size={26}/> Axiom AI</b>}
          {m.role==="assistant"?<div className="answer-rich"><Markdown remarkPlugins={[gfm]} disallowedElements={["img"]}>{m.content}</Markdown></div>:<p>{m.content}</p>}
          {m.sources?.some(s=>s.excerpt) && <details><summary>Source passages ({m.sources.length})</summary>
            {m.sources.map((s,j)=><blockquote key={j}><strong>{s.label}</strong>{s.excerpt}</blockquote>)}</details>}
        </article>)}
        {p.busy && p.messages.at(-1)?.role==="user" && <div className="mc-wait" role="status"><span className="ax-bars" aria-hidden="true"><i/><i/><i/><i/></span> {p.selected.length?"Reading your documents…":"Thinking…"}</div>}
      </div> : null}
      <div className="mc-stage">
        {!chatting && <><AxiomMark size={94}/><h1>How can I <em>help?</em></h1>
          <p>{p.ready===false ? "AI is offline. Attach a document to search its text." : "Ask a question or get help understanding your documents."}</p></>}
        {p.failed && <button className="mc-error" onClick={p.retry}>Files unavailable. Retry</button>}
        <div className="mc-box">
          {!!p.selected.length && <div className="mc-chips">{p.docs.filter(d=>p.selected.includes(d.id)).map(d=>
            <button key={d.id} disabled={locked} title={"Detach "+d.name} onClick={()=>toggle(d.id)}><FileText size={15}/><span>{d.name}</span><X size={14}/></button>)}</div>}
          <textarea ref={input} aria-label="Ask Axiom" maxLength={8000} rows={3} value={p.query} disabled={p.busy}
            placeholder={p.selected.length?"Ask about your documents…":"Ask Axiom anything about a contract…"}
            onChange={e=>{p.setQuery(e.target.value);setMinimum(0);}}
            onKeyDown={e=>{if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();submit();}}}/>
          <div className="mc-tools">
            <button className={p.uploading?"ax-processing":""} onClick={()=>file.current?.click()} disabled={locked || p.selected.length>=5}><Paperclip size={16}/>{p.uploading?"Uploading…":"Upload"}</button>
            {pasteButton}
            <button onClick={library} disabled={locked}><Files size={16}/>My files{p.selected.length?" ("+p.selected.length+")":""}</button>
            <button className="mc-send" aria-label={p.busy?"Stop":needsFiles?"Choose files":"Send"} onClick={p.busy?p.stop:submit}
              disabled={!p.busy && (locked || !p.query.trim())}>{p.busy?<Square size={16}/>:<ArrowUp size={20}/>}</button>
          </div>
        </div>
        {minimum>p.selected.length && <small>Attach {minimum===2?"at least two files":"a file"} to continue.</small>}
        {!chatting && p.ready!==false && <div className="mc-actions">{actions.map(([Icon,title,prompt],i)=>
          <button key={title} disabled={locked} onClick={()=>{
            const min=i===2?2:1;
            p.setQuery(prompt);setMinimum(min);
            if(p.selected.length<min) library();else input.current?.focus();
          }}><Icon size={16}/>{title}</button>)}</div>}
      </div>
      </>}<small className="mc-note">{p.device?.connected?"Files, URLs, reports and chats are saved. Administrators can access documents and reports.":p.device?"Files and chats stay in this tab. Refreshing clears them. Verify results against your agreement.":"Workspace admins can access files and reports. Encrypted records may sync to Nhost. Check answers against the originals."}</small>
      {p.toast && <div role="status" className="toast">{p.toast}</div>}
      <input type="file" hidden ref={file} accept=".pdf,.txt,.docx,.md" onChange={e=>{
        const f=e.target.files?.[0]; if(f) p.upload(f,mode?id=>select([...selected,id]):undefined);e.target.value="";
      }}/>
      <dialog ref={pasteDialog} className="mc-library mc-paste" aria-label={p.device&&!p.device.connected?"Paste text":"Paste text or URL"}>
        <header>{p.device&&!p.device.connected?"Paste text":"Paste text or URL"}<button aria-label="Close" onClick={()=>pasteDialog.current?.close()}><X size={18}/></button></header>
        <p>{p.device&&!p.device.connected?"Paste agreement text. This device session cannot fetch remote pages.":"Paste a public HTTPS link or agreement text. Axiom saves the document in My documents."}</p>
        {!linkOnly && <label><input aria-label="Document title" placeholder="Document title (optional)" value={title} onChange={e=>setTitle(e.target.value)}/></label>}
        <textarea aria-label="Agreement text" placeholder={p.device&&!p.device.connected?"Paste agreement text":"https://... or paste your agreement"} value={agreement} onChange={e=>setAgreement(e.target.value)}/>
        {linkOnly && (!p.device||p.device.connected) && <p>Public pages and direct file links only. For private pages, paste the agreement text.</p>}
        <footer><button disabled={locked || !agreement.trim() || (!!p.device&&!p.device.connected&&linkOnly)} onClick={attachAgreement}>{linkOnly?"Import URL":"Save and attach"}</button></footer>
      </dialog>
      <dialog ref={dialog} className="mc-library" aria-label="My documents" onClose={()=>input.current?.focus()}>
        <header>{p.device?.connected?"Past documents":"My documents"}<button aria-label="Close" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
        <label><Search size={16}/><input placeholder="Search my files" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div>{archiveError&&<p role="alert">Saved reports unavailable.</p>}
        {!!saved.length&&<><h3>Saved reports</h3>{saved.filter(r=>r.filename.toLowerCase().includes(search.toLowerCase())).map(r=>
          <div key={r.id}><FileDownload api={p.api} pdf path={"/api/member-review/pdf/"+r.id} label={r.filename.replace("Axiom_AI_Diligence_Report_","")+" · "+new Date(r.created_at).toLocaleString()}/></div>)}<h3>Uploaded files</h3></>}
        {matches.map(d=><div key={d.id}>
          <button aria-pressed={p.selected.includes(d.id)} disabled={locked || (p.selected.length>=5&&!p.selected.includes(d.id))}
            onClick={()=>toggle(d.id)}>{p.selected.includes(d.id)?<Check size={17}/>:<FileText size={17}/>}{d.name}{d.source&&<small style={{overflowWrap:"anywhere"}}>{d.source}</small>}</button>
          {p.device?.connected&&<button onClick={()=>import("../device/Library").then(m=>m.download(d.id,d.name,"file"))}>Download</button>}
          <button aria-label={"Delete "+d.name} disabled={locked||anyReview||p.busy} onClick={()=>p.remove(d.id)}><Trash2 size={15}/></button>
        </div>)}
        {!matches.length && <p>{search?"No matching files.":"Upload a PDF, DOCX, TXT or Markdown file to get started."}</p>}</div>
        <footer><button onClick={()=>{dialog.current?.close();file.current?.click();}} disabled={locked||p.selected.length>=5}><Plus size={16}/>Upload</button>
        <button onClick={()=>dialog.current?.close()}>Done · {p.selected.length}/{mode==="timeline"?1:5}</button></footer>
      </dialog>
    </main>
  </div></div>;
}

type ReviewEvent = {downloadOnly?:boolean;brief?:string;step?:number;index?:number;content?:string;sources?:string[];error?:string;done?:boolean;id?:string};
function ReviewPage({pasteButton,p,tool,locked,working,setWorking,library,upload,toggle}:{
  p:Props;tool:typeof tools[number];locked:boolean;working:boolean;setWorking:(v:boolean)=>void;
  pasteButton:React.ReactNode;
  library:()=>void;upload:()=>void;toggle:(id:number)=>void;
}){
  const [step,setStep]=useState(-1);
  const [focus,setFocus]=useState(0);
  const [all,setAll]=useState(false);
  const [briefs,setBriefs]=useState<string[]>([]);
  const client=useRef<HTMLDialogElement>(null)
  const [mailError,setMailError]=useState("")
  const [sent,setSent]=useState("")
  const [parts,setParts]=useState<string[]>([]);
  const [sources,setSources]=useState<string[]>([]);
  const [error,setError]=useState("");
  const [report,setReport]=useState("");
  const [downloadOnly,setDownloadOnly]=useState(false);
  const request=useRef<AbortController|null>(null);
  const required=tool.key==="clash"?2:1;
  async function run(){
    const ctrl=new AbortController();
    request.current=ctrl;
    setSent("");setWorking(true);setFocus(0);setBriefs([]);setParts([]);setStep(0);setSources([]);setError("");setReport("");
    try{
      const r=await p.api("/api/member-review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:tool.key,ids:p.selected}),signal:ctrl.signal});
      if(!r.ok) throw Error((await r.json()).error);
      const outputs:string[]=[]
      let citations:string[]=[]
      for await(const e of readJsonLines<ReviewEvent>(r)){
        if(e.content)outputs.push(e.content)
        if(e.sources)citations=e.sources
        if(e.error){failure("review");throw Error(e.error);}
        if(e.sources) setSources(e.sources);
        if(e.step!==undefined) setStep(e.step);
        if(e.content){setBriefs(old=>[...old,e.brief||""]); setParts(old=>[...old,e.content!]);}
        if(e.done){
          if(p.device?.connected&&outputs.length===4){
            try{
              const title=tool.name+" / "+p.docs.filter(d=>p.selected.includes(d.id)).map(d=>d.name).join(", ")+" / "+p.device.label
              await (await import("../device/send")).sendReport(stages,outputs,citations,"archive",title,"",p.email)
              setSent("Saved to Report history")
            }catch{setError("Could not save to history. Download your PDF before leaving. Maximum size is 1.5 MB.")}
          }
          setDownloadOnly(!!e.downloadOnly);setStep(4);setReport(e.id||"");return;}
      }
      if(!ctrl.signal.aborted)failure("review");throw Error("Review interrupted.");
    }catch(e){setError(ctrl.signal.aborted?"Review stopped.":e instanceof Error?e.message:"Review unavailable.");setStep(-1);}
    finally{request.current=null;setWorking(false);}
  }
  return <section className={"mr "+tool.key}>
    <div className="mr-title"><div><small>AXIOM AI / DOCUMENT REVIEW</small><h1>{tool.name}</h1><p>{tool.note}</p></div>
      <Blueprint index={tool.key==="construction"?1:tool.key==="acquisition"?0:2}/></div>
    <div className="mr-panel">
      <strong>{required===2?"Choose at least two documents":"Choose a document"}</strong>
      <p>PDF (including English scans), DOCX, TXT or Markdown · Up to 5 files</p>
      <div className="mc-chips">{p.docs.filter(d=>p.selected.includes(d.id)).map(d=><button key={d.id} disabled={locked} onClick={()=>toggle(d.id)}><FileText size={14}/><span>{d.name}</span><X size={14}/></button>)}</div>
      <div className="mr-tools">
        <button className={p.uploading?"ax-processing":""} disabled={locked||p.selected.length>=5} onClick={upload}><Paperclip size={16}/>{p.uploading?"Uploading…":"Upload"}</button>
        {pasteButton}
        <button disabled={locked} onClick={library}><Files size={16}/>My files</button>
        {working&&step!==4?<button onClick={()=>request.current?.abort()}>Stop</button>:<button className="mr-run" disabled={locked||p.selected.length<required} onClick={run}><Sparkles size={16}/>{step===4?"Run again":"Start review"}</button>}
      </div>
    </div>
    <p>{p.device?.label==="Evidence only"?"Manual checklist only. No AI validation or comparison.":"Each stage checks quotes against extracted text and runs an AI cross-check."} See Clause analysis for text needing review. Check the original for OCR errors.</p>
    <div className="reader-bar"><strong>Review results</strong><small role="status">{parts.length} of 4 complete</small>
      <button aria-pressed={all} onClick={()=>setAll(!all)}>{all?"Focused view":"Compare agents"}</button>
    </div>
    <nav aria-label="Review agents" className="reader-tabs">
      {stages.map((name,i)=><button key={name} data-processing={step===i&&!parts[i]} className={"tone-"+i} aria-pressed={!all&&focus===i}
        onClick={()=>{setFocus(i);setAll(false)}}>
        <span>0{i+1}</span><b>{name}</b>
        <small>{parts[i]?needsReview(parts[i])?"Needs review":<><Check size={13}/>Complete</>:step===i?<><LoaderCircle className="spin" size={13}/>Running</>:step<0?"Ready":"Waiting"}</small>
      </button>)}
    </nav>
    <div className={!all&&sources.length?"reader-body":""}>
      <div className="report-grid">
        {stages.map((name,i)=>(all||i===focus)&&<ReportStage key={name+String(all)} index={i} name={name} content={parts[i]} brief={briefs[i]} running={step===i}/>)}
      </div>
      {!!sources.length&&<aside className="reader-sources">
        <strong><Files size={17}/>Source passages ({sources.length})</strong>
        <p>Match bracketed numbers to these excerpts.</p>
        {sources.map((s,i)=><details key={i}><summary>{s.split("\n")[0]}</summary><p>{s.slice(s.indexOf("\n")+1)}</p></details>)}
      </aside>}
    </div>
    {step===4&&<div className="mr-panel">{report&&<FileDownload api={p.api} pdf path={"/api/member-review/pdf/"+report} label="Download PDF report"/>}{report?
      <ClientReport downloadOnly={downloadOnly} key={report} id={report} api={p.api} sender={p.email} working={working} setWorking={setWorking}/>:
      p.device?<>{["Save PDF",...(p.device.connected?["Email client","Email PDF to me"]:[])].map(action=><button key={action} disabled={working} onClick={async()=>{
        const recipient=p.email
        if(action==="Email client"){setMailError("");setSent("");client.current?.showModal();return}
        if(action==="Email PDF to me"&&!confirm("Send this risk brief through Gmail to "+p.email+"?"))return
        setWorking(true);setError("")
        try{await (await import("../device/send")).sendReport(stages,parts,sources,action,recipient,"",p.email,p.docs.filter(d=>p.selected.includes(d.id)).map(d=>d.name).join(", "))}
        catch{setError("Report export failed. Check your connection and try again.")}
        finally{setWorking(false)}
      }}>{action}</button>)}</>:<p>Email requires a verified personal account and configured SMTP.</p>}</div>}
    {sent&&<p role="status">{sent}</p>}
    {p.device?.connected&&<dialog className="mc-library mc-paste" aria-label="Email client" ref={client} onCancel={e=>{if(working)e.preventDefault()}}>
      <form style={{display:"grid",gap:16}} onSubmit={async e=>{
        e.preventDefault()
        const form=e.currentTarget,fields=new FormData(form)
        const to=String(fields.get("recipient")).trim(),note=String(fields.get("message")).trim()
        if(!note){setMailError("Enter a message.");return}
        setWorking(true);setMailError("")
        try{
          await (await import("../device/send")).sendReport(stages,parts,sources,"Email client",to,note,p.email,p.docs.filter(d=>p.selected.includes(d.id)).map(d=>d.name).join(", "))
          setSent("Report sent to "+to);form.reset();client.current?.close()
        }catch(err){setMailError(err instanceof Error?err.message:"Could not send the report.")}
        finally{setWorking(false)}
      }}>
        <header>Email client</header>
        <label>Client email<input name="recipient" type="email" required maxLength={254} disabled={working} placeholder="client@example.com"/></label>
        <label>Message<textarea name="message" required maxLength={1000} disabled={working} style={{height:130}} placeholder="Add a message for your client"/></label>
        <p><FileText size={16}/> Axiom-review.pdf includes the full review and source excerpts. Your email address will be visible to the recipient.</p>
        {mailError&&<p role="alert">{mailError}</p>}
        <footer><button type="button" disabled={working} onClick={()=>client.current?.close()}>Cancel</button><button disabled={working}>{working?"Sending...":"Send PDF"}</button></footer>
      </form>
    </dialog>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
