import {modelFor,type Profile} from "./modes";
let worker:Worker|undefined;
let busy=false;
const available=new EventTarget();
export function release(){worker?.terminate();worker=undefined}
export async function generate(profile:Profile,system:string,input:string,signal:AbortSignal,status:(s:string)=>void,schema?:object):Promise<string>{
  signal.throwIfAborted();
  if(profile.cloud){
    status("Cloudflare AI - processing selected text...")
    const r=await fetch("/api/infer",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({system,input,schema}),signal})
    if(r.status===429)throw Error("Hourly limit reached. Switch to Lite or Evidence only.")
    const data=await r.json()
    if(!r.ok)throw Error(data.error||"Cloud unavailable. Choose a local mode.")
    return data.answer
  }
  while(busy){
    status("Waiting for on-device AI…")
    await new Promise<void>(resolve=>{
      const wake=()=>{
        signal.removeEventListener("abort",wake);
        available.removeEventListener("idle",wake);
        resolve();
      };
      signal.addEventListener("abort",wake);
      available.addEventListener("idle",wake);
    })
    signal.throwIfAborted()
  }
  const model=modelFor(profile,!!schema);
  const w=worker??=new Worker(new URL("./model.worker.ts",import.meta.url),{type:"module"});
  busy=true;
  return new Promise<string>((resolve,reject)=>{
    const stop=()=>{cleanup();release();reject(new Error("Analysis stopped."))};

    const timer=setTimeout(()=>{cleanup();release();reject(Error("Model loading timed out. Check your connection or choose Lite."))},900000);
    const cleanup=()=>{clearTimeout(timer);signal.removeEventListener("abort",stop);busy=false;w.onmessage=null;w.onerror=null;available.dispatchEvent(new Event("idle"))};
    const fail=(message:string)=>{cleanup();release();reject(Error("On-device AI unavailable. Try Lite or evidence only. "+message.slice(0,160)))};
    w.onerror=e=>fail(e.message||"Check browser GPU support.");
    w.onmessage=({data})=>{
      if(data.progress){status(data.progress);return}
      if(data.error){
        if(profile.onLite&&profile.tier!=="Lite"&&!signal.aborted&&/quota|cache|download|fetch|memory|allocation|buffer size/i.test(data.error)){
          cleanup();release();
          profile.tier="Lite";
          profile.onLite();
          resolve(generate(profile,system,input,signal,s=>status("Switched to Lite - "+s),schema));
          return;
        }
        fail(data.error);return
      }
      cleanup();resolve(data.answer);
    };
    signal.addEventListener("abort",stop,{once:true});
    status("Preparing "+model.split("-q4")[0]+"...");
    w.postMessage({model,system,input,schema});
  });
}
