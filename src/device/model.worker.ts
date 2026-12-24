import {prebuiltAppConfig,CreateMLCEngine, type MLCEngine} from "@mlc-ai/web-llm";
let engine:MLCEngine|undefined;
let current="";
self.onmessage=async({data:{model,system,input,schema}})=>{
  try{
    if(!engine||model!==current){
      await engine?.unload();
      engine=undefined;
      engine=await CreateMLCEngine(model,{
        appConfig:import.meta.env.MODE==="connected"?{...prebuiltAppConfig,model_list:prebuiltAppConfig.model_list.map(record=>record.model_id===model?{...record,model:location.origin+"/api/models/"+model}:record)}:prebuiltAppConfig,
        initProgressCallback:({text})=>postMessage({progress:text})});
      current=model;
    }
    postMessage({progress:"Reading evidence on this device…"});
    const response=await engine.chat.completions.create({
      messages:[{role:"system",content:system},{role:"user",content:input}],
      temperature:0.1,max_tokens:schema?1350:1700,
      ...(model.startsWith("Qwen3")?{extra_body:{enable_thinking:false}}:{}),
      ...(schema?{response_format:{type:"json_object" as const,schema:JSON.stringify(schema)}}:{})
    });
    const answer=response.choices[0]?.message.content?.replace(/^<think>[\s\S]*?<\/think>\s*/,"").trim();
    if(!answer) throw Error("Empty model response");
    postMessage({answer});
  }catch(e){postMessage({error:e instanceof Error?e.message:"WebGPU failed"});}
};
