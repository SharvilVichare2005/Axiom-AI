import {useRef,useState,useEffect} from "react"
import {generate,release} from "./engine"
import {detect,modelFor,type Tier} from "./modes"
export async function download(id:number,name:string,kind:string){
 try{
 const r=await fetch("/api/original",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id,kind})})
 if(!r.ok)throw Error()
 const a=document.createElement("a")
 a.href=URL.createObjectURL(await r.blob());a.download=kind==="report"?"Axiom-review-"+id+".pdf":name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch{alert("Download failed. Refresh and try again.")}
}
export type Stored={account_id:number;id:number;name:string;source:string;created:string;kind:string}
export function Library({files,members}:{files:Stored[];members:{id:number,email:string}[]}){
 const [search,set]=useState("")
 return <article className="settings-card"><h3>Documents by account</h3>
 <input type="search" placeholder="Search users or documents" value={search} onChange={e=>set(e.target.value.toLowerCase())}/>
 {members.map(u=>{
 const rows=files.filter(f=>f.account_id===u.id&&(u.email+" "+f.name+" "+f.source).toLowerCase().includes(search))
 return rows.length?<details key={u.id} style={{paddingBlock:14,overflowWrap:"anywhere"}}><summary style={{cursor:"pointer"}}>{u.email} ({rows.length})</summary>
 {rows.map(f=><div className="document-row" key={f.kind+f.id}><div className="doc-details"><b>{f.name}</b><small>{new Date(f.created).toLocaleString()} {f.source}</small></div><button className="outline-button" onClick={()=>download(f.id,f.name,f.kind)}>Download</button></div>)}</details>:null
 })}
 {!files.length&&<p>No stored documents.</p>}</article>
}
export function Models({controls,owner,refresh}:{controls:Record<string,boolean>;owner:boolean;refresh:()=>void}){
 const [status,show]=useState(""),[scores,set]=useState<Record<string,string>>({})
 const ctrl=useRef<AbortController|null>(null)
 useEffect(()=>()=>{ctrl.current?.abort();release()},[])
 async function test(tier:Tier,review:boolean){
 const key=tier+review
 const abort=new AbortController();ctrl.current=abort
 show("Checking WebGPU...")
 try{
 const profile={...await detect(),tier}
 if(!profile.gpu)throw Error("WebGPU unavailable on this device.")
 const answer=await generate(profile,"Return only a JSON array of numbers in the requested order.", "Invoice INR 82500. Dated 2 April. Due within 17 days. Penalty 3 percent annually. Return invoice amount, payment days, annual penalty percent.",abort.signal,show,review?{type:"array",items:{type:"integer"}}:undefined)
 const values=JSON.parse(answer)
 if(!Array.isArray(values)||values.length!==3)throw Error("Invalid result format")
 set(old=>({...old,[key]:[82500,17,3].filter((n,i)=>values[i]===n).length+" / 3 correct"}))
 }catch(e){set(old=>({...old,[key]:String(e).slice(0,110)}))}
 finally{show("");release()}
 }
 return <><article className="settings-card"><h3>Model checks</h3><p>Each AI stage checks quotes against extracted text and runs an AI cross-check. See Clause analysis for text needing review. Check the original for OCR errors. Evidence-only mode uses a manual checklist without AI validation or comparison.</p><p>Hosted chat and four review stages use Cloudflare Workers AI, Llama 3.1 8B FP8 Fast. Local checks below run separately.</p>
 <p>WebLLM on this browser. One synthetic invoice tests amount, days and rate. This is not a measure of legal accuracy. First run downloads model weights.</p>
 {(["Lite","Balanced","Advanced"] as Tier[]).map(tier=><section key={tier}><h4>{tier}</h4>{[false,true].map(review=><div key={String(review)} className="document-row"><div className="doc-details"><b>{review?"Four-agent review":"Chat"} · {modelFor({tier,gpu:true,fp16:true},review).split("-q4")[0]}</b><small>4-bit · FP16 or FP32 · {scores[tier+review]||"Untested"}</small></div><button className="outline-button" disabled={!!status} onClick={()=>test(tier,review)}>Test</button></div>)}</section>)}
 <p>Evidence only uses keyword matching without a model.</p>
 {status&&<p role="status">{status} <button onClick={()=>ctrl.current?.abort()}>Stop</button></p>}</article>
 <article className="settings-card"><h3>Workspace services</h3>
 {["inference","uploads","import","email"].map(feature=><div key={feature} className="document-row"><b>{feature==="inference"?"Cloud AI":feature==="email"?"Report email":feature==="import"?"URL import":"Document uploads"}</b>
 <button className="outline-button" disabled={!owner} onClick={async()=>{
 const enabled=controls[feature]===false
 if(!confirm((enabled?"Enable ":"Disable ")+feature+" for all users?"))return
 const r=await fetch("/api/controls",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({feature,enabled})})
 if(r.ok)refresh();else alert("Could not update setting.")
 }}>{controls[feature]===false?"Off":"On"}</button></div>)}</article></>
}
