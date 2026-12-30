import {useRef,useState} from "react"
import {History,X} from "lucide-react"
import {createPortal} from "react-dom"

type Entry={id:number,title:string,created:string}
export function ReportHistory({locked,closeMenu}:{locked:boolean,closeMenu:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [rows,list]=useState<Entry[]>([]),[selected,select]=useState<Entry>()
 const [busy,setBusy]=useState(false),[notice,show]=useState(""),[more,next]=useState(false)
 async function request(path:string,entry?:Entry,fields?:FormData){
   setBusy(true);show("")
   try{
     const headers=new Headers({"content-type":"application/json"})
     if(fields){
       const note=String(fields.get("message")).trim()
       if(!note)throw Error()
       headers.set("X-Client-Email",String(fields.get("recipient")).trim())
       headers.set("X-Client-Message",btoa(String.fromCharCode(...new TextEncoder().encode(note))))
     }
     const r=await fetch("/api/"+path,{method:"POST",headers,body:JSON.stringify(path==="history"?{before:entry?.id}:{id:entry?.id})})
     if(!r.ok){show(r.status===429?"Sending limit reached. Try later.":"Request failed. Check your session and try again.");return}
     if(path==="history"){
       const result:Entry[]=await r.json()
       list(old=>[...(entry?old:[]),...result.slice(0,20)]);next(result.length>20)
     }else if(path==="download"){
       const a=document.createElement("a")
       a.href=URL.createObjectURL(await r.blob());a.download="Axiom-review-"+entry?.id+".pdf";a.click()
       setTimeout(()=>URL.revokeObjectURL(a.href),60000)
     }else if(path==="remove-report"){
       list(old=>old.filter(x=>x.id!==entry?.id));show("Report deleted.")
     }else{select(undefined);show("Report sent to "+fields?.get("recipient"))}
   }catch{show("Check your connection and message, then retry.")}
   finally{setBusy(false)}
 }
 return <>
 <button title="Report history" disabled={locked||busy} onClick={()=>{closeMenu();select(undefined);list([]);next(false);dialog.current?.showModal();void request("history")}}><History size={18}/>Report history</button>
 {createPortal(<dialog ref={dialog} className="mc-library mc-paste" aria-label="Report history">
 <header>Report history<button aria-label="Close history" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
 <div style={{overflowY:"auto",maxHeight:"65dvh",padding:"0 4px"}}>
 {selected?<form onSubmit={e=>{e.preventDefault();void request("resend",selected,new FormData(e.currentTarget))}}>
 <strong>{selected.title}</strong><p>The saved PDF includes source excerpts. Your email address will be visible to the client.</p>
 <label>Client email<input required type="email" name="recipient" maxLength={254}/></label>
 <label>Message<textarea required name="message" maxLength={1000} style={{height:120}}/></label>
 <footer><button type="button" disabled={busy} onClick={()=>select(undefined)}>Back</button><button disabled={busy}>Send PDF</button></footer>
 </form>:<>
 {!busy&&!rows.length&&!notice&&<p>Your next completed review will appear here.</p>}
 {rows.map(row=><section key={row.id} style={{borderBottom:"1px solid #dae7e1",paddingBlock:14,overflowWrap:"anywhere"}}>
 <strong>{row.title}</strong><p>{new Date(row.created).toLocaleString()}</p>
 <footer style={{flexWrap:"wrap"}}><button disabled={busy} onClick={()=>{if(confirm("Permanently delete this saved report?"))void request("remove-report",row)}}>Delete</button>
 <button disabled={busy} onClick={()=>request("download",row)}>Download PDF</button>
 <button disabled={busy} onClick={()=>{show("");select(row)}}>Resend to client</button></footer></section>)}
 {more&&<button disabled={busy} onClick={()=>request("history",rows.at(-1))}>Load older reports</button>}
 </>}
 </div>
 <p role="status">{busy?"Working...":notice}</p>
 </dialog>,document.body)}
 </>
}
