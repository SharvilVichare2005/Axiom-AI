import test from "node:test";
import assert from "node:assert/strict";
import {numericIndex,paymentEvidence,checkFinding} from "./evidence-check.js";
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

test("payment evidence survives missing model output and rejects reversed roles",async()=>{
  const text="The invoice amount is INR 120,000 excluding taxes. Payment is due within 30 calendar days of receipt. Late payment interest is 12% per annum, calculated as simple interest on the unpaid amount using a 365-day year.";
  const report=await runReview("full",[{id:1,name:"Terms",text}],async system=>{
    if(system.startsWith("Audit"))return '{"approved":[1,2,3]}';
    return system.startsWith("Draft")?'{"solutions":[]}':'{"findings":[]}';
  },()=>{},new AbortController().signal,2);
  for(const section of report.sections){
    assert.match(section,/3 source-linked/);
    assert.match(section,/12% per annum/);
    assert.match(section,/30 calendar days/);
    assert.match(section,/120,000/);
  }
  for(const finding of ["The payee shall make payment.","The payer shall not charge interest.","The payer faces penalties.","Interest is 12% per month."]){
    assert.equal(checkFinding({source:1,quote:text,finding,risk:""},[{id:1,name:"Terms",text,start:0,documentId:1}],1,[]),false);
  }
});

test("PDF headings and wrapped lines preserve quoted figures even if AI skips them",()=>{
  const text="Schedule B\nPayment\nThe invoice amount is USD 245,000 excluding taxes.\nInterest\nLate payment interest is 1.5% per month, calculated as simple interest on the unpaid amount using a 365-day year.\nNotice\nEither party may terminate on 60 calendar\ndays of written notice.";
  const source=[{id:7,name:"Sample",text,start:0,documentId:1}];
  assert.equal(paymentEvidence(source,0,[]).length,2);
  const rows=numericIndex(source);
  assert.equal(rows.length,3);
  assert.match(rows[1],/1.5% per month/);
  assert.match(rows[2],/60 calendar days of written notice. \[7\]/);
});

test("incident reporting obligations do not imply contractual penalties",()=>{
  const text="The provider must report unauthorized access within 48 hours of discovery.";
  assert.equal(checkFinding({source:1,quote:text,finding:"Missing this deadline could lead to penalties.",risk:""},[{id:1,name:"Terms",text,start:0,documentId:1}],2,[]),false);
});
