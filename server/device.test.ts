import test from "node:test";
import assert from "node:assert/strict";
import {checkFinding} from "./evidence-check.js";
import {chooseMode,modelFor} from "../src/device/modes.js";
import {runReview} from "./member-review.js";
import {prebuiltAppConfig} from "@mlc-ai/web-llm";
test("GPU detection distinguishes mobile, desktop and unsupported devices",()=>{
  const gb=1024**3;
  assert.equal(chooseMode(true,true,8,12,gb,false).tier,"Advanced");
  assert.equal(chooseMode(true,true,8,12,gb,true).tier,"Balanced");
  assert.equal(chooseMode(true,true,4,8,gb,true).tier,"Lite");
  assert.equal(chooseMode(false,false,8,16,gb,false).gpu,false);
  for(const tier of ["Advanced","Balanced","Lite"] as const)
    for(const fp16 of [false,true])for(const review of [true,false]){
      const name=modelFor({gpu:true,fp16,tier},review);
      assert.ok(prebuiltAppConfig.model_list.some(m=>m.model_id===name),name);
    }
});
test("two-passage browser review carries approved risks through all four stages",async()=>{
  const quote="The buyer owes payment within thirty days.";
  const steps:number[]=[];
  const report=await runReview("full",[{id:1,name:"Example",text:quote}],async(system)=>{
    if(system.startsWith("Audit"))return '{"approved":[1]}';
    if(system.startsWith("Draft"))return JSON.stringify({solutions:[{risk:"R1",proposedWording:"The buyer shall confirm the due date in writing before payment.",verificationQuestion:"Is this agreed?"}]});
    return JSON.stringify({findings:[{source:1,quote,finding:"Payment timing requires attention.",risk:""}]});
  },e=>{if("step" in e) steps.push(Number(e.step))},new AbortController().signal,2);
  assert.deepEqual(steps,[0,1,2,3]);
  assert.match(report.sections[3],/R1 .*Proposed change/);
});

test("the risk agent cannot treat a bare price or date as a risk",()=>{
  for(const quote of ["The invoice amount is fixed at INR 50,000.","The delivery deadline is fixed at 1 May 2027."]){
    const item={source:1,quote,finding:quote,risk:""};
    const docs=[{id:1,name:"Example",documentId:1,start:0,text:quote}];
    assert.equal(checkFinding(item,docs,1,[]),true);
    assert.equal(checkFinding(item,docs,2,[]),false);
  }
});
