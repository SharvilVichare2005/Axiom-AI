export type Tier="Advanced"|"Balanced"|"Lite";
export type Profile={cloud?:boolean;onLite?:()=>void;tier:Tier;gpu:boolean;fp16:boolean};
export function chooseMode(gpu:boolean,fp16:boolean,memory:number,cores:number,buffer:number,mobile:boolean):Profile {
  // Browser memory hints are rounded, sometimes capped at 8 GB. Allocation can still fail.
  const advanced=!mobile && memory>=8 && cores>=8 && buffer>=1024**3;
  const balanced=memory>=8 && cores>=4 && buffer>=512*1024**2;
  return {tier:!gpu?"Lite":advanced?"Advanced":balanced?"Balanced":"Lite",gpu,fp16};
}
export async function detect(){
  const n=navigator as Navigator & {deviceMemory?:number;gpu?:{requestAdapter():Promise<{features:Set<string>;limits:{maxBufferSize:number}}|null>}};
  const adapter=await n.gpu?.requestAdapter().catch(()=>null);
  const storage=await navigator.storage?.estimate?.().catch(()=>undefined);
  // Best-effort storage can hit a lower cache limit than the advertised origin quota.
  const persistent=await navigator.storage?.persisted?.().catch(()=>false);
  const constrained=!persistent || !storage?.quota || storage.quota-(storage.usage||0)<5*1024**3;
  return chooseMode(!!adapter,!!adapter?.features.has("shader-f16"),constrained?0:n.deviceMemory||0,n.hardwareConcurrency||1,adapter?.limits.maxBufferSize||0,/Android|iPhone|iPad|Mobile/i.test(n.userAgent));
}
export function modelFor(profile:Profile,review:boolean){
  const base=profile.tier==="Lite"?"Qwen2.5-1.5B-Instruct":profile.tier==="Advanced"&&!review?"Qwen2.5-7B-Instruct":"Qwen3.5-4B";
  return base+(profile.fp16?"-q4f16_1-MLC":"-q4f32_1-MLC");
}
