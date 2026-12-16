import {useState} from "react";
import {Download} from "lucide-react";

export function FileDownload({api,path,pdf=false,label="Download"}:{
  api:(path:string)=>Promise<Response>;path:string;pdf?:boolean;label?:string
}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function save(){
    setBusy(true);setError("");
    try{
      const r=await api(path);
      if(!r.ok) throw Error(r.status===404?"File unavailable. Refresh your list.":"Download failed. Please sign in again.");
      const disposition=r.headers.get("content-disposition")||"";
      if(!/^attachment/i.test(disposition)) throw Error("No file returned. Try again.");
      const blob=await r.blob();
      if(pdf && await blob.slice(0,5).text()!=="%PDF-") throw Error("Invalid PDF response.");
      const link=document.createElement("a");
      link.download=disposition.match(/filename="([^"]+)"/i)?.[1] || (pdf?"Axiom-Report.pdf":"Axiom-document");
      link.href=URL.createObjectURL(blob);
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    }catch(e){setError(e instanceof Error?e.message:"Download failed.");}
    finally{setBusy(false);}
  }
  return <><button type="button" className="outline-button" disabled={busy} onClick={save}><Download size={16}/>{busy?"Downloading…":label}</button>{error&&<small role="alert">{error}</small>}</>;
}
