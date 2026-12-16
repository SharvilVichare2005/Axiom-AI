import { useState } from "react";
import { Mail, Paperclip, Sparkles } from "lucide-react";
import { clientMail, reportNote, reportSubject, type ClientMail } from "../../shared/client-mail";

type Props = {
  api:(path:string,init?:RequestInit)=>Promise<Response>;
  id:string;
  sender:string;
  downloadOnly:boolean;
  working:boolean;
  setWorking:(v:boolean)=>void;
};

export function ClientReport({api,id,sender,working,setWorking,downloadOnly}:Props) {
  const [draft,update]=useState<ClientMail>({id,to:"",subject:reportSubject,message:reportNote});
  const [preview,setPreview]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState("");
  const [suggestion,setSuggestion]=useState<Pick<ClientMail,"subject"|"message">>();
  const [drafting,setDrafting]=useState(false);
  async function suggest(){
    if(working||drafting)return;
    setDrafting(true);setError("");setSuggestion(undefined);
    try{
      const response=await api("/api/member-review/suggest",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
      if(response.status===429)throw Error("Wait a minute before requesting another draft.");
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      setSuggestion(clientMail.pick({subject:true,message:true}).parse(body));
    }catch(e){setError(e instanceof Error?e.message:"AI unavailable. Your draft is unchanged.");}
    finally{setDrafting(false);}
  }
  async function send(){
    if(working || !preview || downloadOnly) return;
    setWorking(true);
    setError("");
    try {
      const response=await api("/api/member-review/email",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
      if(!response.ok) throw Error(response.status===429?"Too many attempts. Please wait a minute.":(await response.json()).error);
      setSent(true);
    }catch(e){setError(e instanceof Error?e.message:"Email unavailable.");}
    finally{setWorking(false);}
  }
  if(sent) return <p role="status">Report submitted for delivery to {draft.to}.</p>;
  return <form className="client-report" onSubmit={event=>{
    event.preventDefault();
    const result=clientMail.safeParse(draft);
    if(!result.success){setError("Enter one valid client email address, a subject and a message."); return;}
    if(result.data.to.toLowerCase()===sender.toLowerCase()){setError("Enter your client’s address instead of your own.");return;}
    update(result.data);setError("");setPreview(true);
  }}>
    <h3><Mail size={20}/> Email report to client</h3>
    {downloadOnly?<p>Draft only. Sending requires verified email and configured SMTP.</p>:<p>Sent by Axiom AI. Your client can reply to {sender}. Available for 30 minutes after review.</p>}
    {preview ? <div className="client-preview">
      <strong>To {draft.to}</strong><b>{draft.subject}</b>
      <div className="client-letter"><header>Axiom AI</header><h4>Your contract review</h4>
        <p>Shared by {sender}</p><p>{draft.message}</p><small>The attached PDF includes the summary, full analysis and quoted source passages. Check the original documents before acting.</small></div>
    </div> : <>
      <label>Client email<input type="email" autoComplete="off" required maxLength={254} value={draft.to}
        placeholder="client@example.com" onChange={e=>update({...draft,to:e.target.value})}/></label>
      <div className="mr-tools"><button type="button" disabled={drafting||working} onClick={suggest}><Sparkles size={16}/>{drafting?"Drafting…":"Suggest email with AI"}</button></div>
      {suggestion&&<div className="client-preview"><strong>AI suggestion · Check the details</strong><b>{suggestion.subject}</b><p>{suggestion.message}</p>
        <div className="mr-tools"><button type="button" onClick={()=>setSuggestion(undefined)}>Dismiss</button>
        <button type="button" className="mr-run" onClick={()=>{update({...draft,...suggestion});setSuggestion(undefined);}}>Use suggestion</button></div></div>}
      <label>Subject<input required maxLength={140} value={draft.subject} onChange={e=>update({...draft,subject:e.target.value})}/></label>
      <label>Message<textarea required maxLength={2000} rows={4} value={draft.message} onChange={e=>update({...draft,message:e.target.value})}/></label>
    </>}
    <p><Paperclip size={15}/> Full PDF report with quoted source passages. Check that the recipient is authorized to receive it.</p>
    {error && <p role="alert">{error}</p>}
    {preview ? <div className="mr-tools"><button type="button" disabled={working} onClick={()=>setPreview(false)}>Edit</button>
      {!downloadOnly&&<button type="button" className="mr-run" disabled={working} onClick={send}>{working?"Sending…":"Send to client"}</button>}</div>
      : <button className="mr-run" type="submit">Review email</button>}
  </form>;
}
