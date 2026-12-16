import {useEffect,useState} from "react";
import {Sparkles,X} from "lucide-react";
import {recovery,type Issue} from "../../shared/assistance";

export function failure(issue:Issue){
  window.dispatchEvent(new CustomEvent("axiom-failure",{detail:issue}));
}

export default function FailureHelp({csrf}:{csrf:string}){
  const [issue,show]=useState<Issue>();
  const [tip,setTip]=useState("");
  const [loading,setLoading]=useState(false);
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const receive=(event:Event)=>{
      const key=(event as CustomEvent<Issue>).detail;
      if(Object.hasOwn(recovery,key)){show(key);}
    };
    window.addEventListener("axiom-failure",receive);
    return ()=>window.removeEventListener("axiom-failure",receive);
  },[]);
  useEffect(()=>{
    setTip("");setOffline(false);
    if(!issue)return;
    const ctrl=new AbortController();
    setLoading(true);
    fetch("/api/assistance",{method:"POST",signal:ctrl.signal,headers:{"Content-Type":"application/json","x-csrf-token":csrf},body:JSON.stringify({issue})})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(data=>{if(!ctrl.signal.aborted)setTip(data.advice);})
      .catch(()=>{if(!ctrl.signal.aborted)setOffline(true);})
      .finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});
    return ()=>ctrl.abort();
  },[issue,csrf]);
  if(!issue)return null;
  return <aside className="failure-help" aria-live="polite">
    <button aria-label="Dismiss help" onClick={()=>show(undefined)}><X size={18}/></button>
    <strong><Sparkles size={18}/> {tip?"AI suggestion":"Troubleshooting"}</strong>
    <p>{tip||recovery[issue].join(" ")}</p>
    {loading&&<small>Asking Axiom AI…</small>}{offline&&<small>AI unavailable · Showing built-in guidance</small>}
  </aside>;
}
