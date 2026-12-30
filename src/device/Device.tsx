import {useEffect,useMemo,useRef,useState} from "react";
import MemberChat from "../components/MemberChat";
import {detect,modelFor,type Profile,type Tier} from "./modes";
import {localApi} from "./local";
import {extractFile,type Doc} from "./files";
import {release} from "./engine";
import "./device.css";

type Msg={role:string;content:string;sources?:{label:string;excerpt?:string}[]};
const sample="Sample design agreement. Cedar Studio will deliver a website to Indigo Books by 1 May 2027. Invoice date: 1 April 2027. Invoice amount: INR 50,000. Payment is due within 15 days of invoice date. Late interest is 1% per month on outstanding principal. Indigo Books may terminate immediately without paying for completed work. Cedar Studio must transfer all source files.";
export default function Device({account,signOut,adminView}:{account?:string;signOut?:()=>void;adminView?:(open:()=>void)=>React.ReactNode}={}){
  const [auto,setAuto]=useState<Profile>({tier:"Lite",gpu:false,fp16:false});
  const [mode,setMode]=useState(account?"Cloud":"Auto");
  const [checking,setChecking]=useState(true);
  const [docs,setDocs]=useState<Doc[]>([]);
  const [selected,select]=useState<number[]>([]);
  const [query,setQuery]=useState("");
  const [messages,setMessages]=useState<Msg[]>([]);
  const [history,setHistory]=useState<{id:string;title:string;messages:Msg[]}[]>([]);
  const [active,setActive]=useState("");
  const [busy,setBusy]=useState(false),[uploading,setUpload]=useState(false);
  const [status,progress]=useState("");
  const [error,setError]=useState("");
  const controller=useRef<AbortController|null>(null);
  const counter=useRef(0);
  useEffect(()=>{void detect().then(setAuto).catch(()=>{}).finally(()=>setChecking(false));return release},[]);
  const profile=useMemo(()=>({...auto,cloud:mode==="Cloud",onLite:mode==="Auto"?()=>setAuto(prev=>({...prev,tier:"Lite"})):undefined,tier:mode==="Cloud"||mode==="Auto"||mode==="Evidence" ?auto.tier:mode as Tier,gpu:mode==="Cloud"||auto.gpu&&mode!=="Evidence"}),[auto,mode]);
  const [restoring,restore]=useState(!!account)
  useEffect(()=>{
    if(!account)return
    let live=true
    async function load(){
      let after=0
      const rows:Doc[]=[]
      for(;;){
        const r=await fetch("/api/library",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({after})})
        if(!r.ok)throw Error()
        const data=await r.json()
        if(!live)return
        if(!after)setHistory(data.chats)
        rows.push(...data.docs)
        if(data.docs.length<10)break
        after=rows[rows.length-1].id
      }
      setDocs(rows)
    }
    void load().catch(()=>{if(live)setError("Could not restore saved documents. Refresh to retry.")}).finally(()=>{if(live)restore(false)})
    return ()=>{live=false}
  },[account])
  const api=useMemo(()=>localApi(docs,profile,progress),[docs,profile]);
  const label=profile.cloud?"Cloud AI":profile.gpu?profile.tier+" · WebGPU":"Evidence only";
  function reset(){setMessages([]);setQuery("");setActive("");select([])}
  async function upload(file:File|string,done?:(id:number)=>void){
    setUpload(true);setError("");
    try{
      const source=typeof file==="string"?file:""
      if(typeof file==="string"&&account){
        const response=await fetch("/api/import",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:file})});
        if(!response.ok)throw Error((await response.json()).error||"Import failed.");
        const blob=await response.blob();
        file=new File([blob],new URL(file).hostname+(blob.type.includes("pdf")?".pdf":".txt"),{type:blob.type});
      }
      if(typeof file==="string")throw Error("Paste the agreement text or upload the downloaded file. URL import needs the connected portal.");
      const text=(await extractFile(file,progress)).trim();
      if(!text||text.length>200000)throw Error("No readable text or more than 200,000 characters. Try a smaller document.");
      const name=file.name
      let id=++counter.current
      if(account){
        const body=new FormData()
        body.set("file",file);body.set("source",source);body.set("text",text)
        const r=await fetch("/api/store-file",{method:"POST",body})
        if(!r.ok)throw Error("Upload could not be saved. Check storage, permissions and file size.")
        id=(await r.json()).id
      }
      setDocs(old=>[...old,{id,name,text,source}]);
      if(done)done(id);else select([...selected,id]);
    }catch(e){setError(e instanceof Error?e.message:"File unavailable.")}
    finally{setUpload(false);progress("")}
  }
  async function send(){
    const ctrl=new AbortController();controller.current=ctrl;
    const next=[...messages,{role:"user",content:query}];
    setMessages(next);setBusy(true);setQuery("");setError("");
    try{
      const r=await api("/api/chat",{body:JSON.stringify({message:query,documentIds:selected}),signal:ctrl.signal});
      const data=await r.json();
      const result=[...next,{role:"assistant",content:data.answer,sources:data.sources}];
      const id=active||crypto.randomUUID();
      setActive(id);setMessages(result);setHistory(h=>[{id,title:next[0].content.slice(0,60),messages:result},...h.filter(c=>c.id!==id)]);
      if(account)await fetch("/api/save-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id,title:next[0].content.slice(0,60),messages:result})}).then(r=>{if(!r.ok)throw Error()}).catch(()=>setError("Chat could not be saved."))
    }catch(e){setMessages(messages);setQuery(query);if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:"Chat unavailable")}
    finally{setBusy(false);progress("")}
  }
  if(restoring)return <div className="opening">Opening past documents...</div>
  return <MemberChat adminView={adminView} api={api} email={account||"Local session"} demo={false} busy={busy} uploading={uploading} loading={checking} failed={false} docs={docs} selected={selected} select={select}
    history={history} active={active} messages={messages} query={query} setQuery={setQuery} toast="" ready={true}
    upload={upload} remove={async id=>{
      if(account){
        if(!confirm("Delete this saved file? Existing reviews and chats are retained."))return
        const r=await fetch("/api/delete-file",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id})}).catch(()=>null)
        if(!r?.ok){setError("Could not delete file.");return}
      }
      setDocs(docs.filter(d=>d.id!==id));select(selected.filter(n=>n!==id))}}
    open={id=>{setActive(id);setMessages(history.find(h=>h.id===id)?.messages||[]);select([])}} reset={reset}
    retry={()=>location.reload()} logout={()=>{if(signOut)return signOut();if(confirm("Clear local files and chats from this tab?"))location.reload()}} send={send} stop={()=>controller.current?.abort()}
    device={{connected:!!account,label,controls:(locked,attach,review)=><div className="device-bar">
      <select aria-label="Processing mode" title={label} value={mode} disabled={locked||!!status} onChange={e=>{release();progress("");setError("");setMode(e.target.value)}}>
        {account&&<option value="Cloud">Cloud AI - no model download</option>}
        <option value="Auto">Auto · {checking?"Checking…":auto.gpu?auto.tier:"No WebGPU"}</option>
        {["Advanced","Balanced","Lite"].map(t=><option key={t} disabled={!auto.gpu}>{t}</option>)}
        <option value="Evidence">Evidence only</option>
      </select>
      <button disabled={locked||!!status||selected.length>=5} onClick={()=>upload(new File([sample],"Sample agreement.txt"),attach)}>Try sample</button>
      <small role="status">{error||status||(profile.cloud?"Cloudflare AI processes your prompt and document excerpts. Choose Auto for on-device AI.":profile.gpu?modelFor(profile,review).split("-q4")[0]+" · First use may download several GB. Smaller models may miss terms.":"Local checklist and excerpt search only. No AI inference.")}</small>
      {error&&<button onClick={()=>setError("")}>Dismiss</button>}
    </div>}}/>;
}
