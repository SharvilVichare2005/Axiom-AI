import { dateAt, paymentSchedule } from "../../shared/calendarInterest";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { RotateCcw, Scale, Search } from "lucide-react";
import "./TimeMachine.css";

type Props = { id:number; api:(path:string, init?:RequestInit)=>Promise<Response> };
type Passage = {start:number; end:number; text:string};
type Answer = {answer:string; sources:{label:string; excerpt?:string}[]};
const topics = ["Payment terms","Late charges","Notice & cure","Termination"];
type Extracted = ReturnType<typeof import("../../server/paymentTerms").paymentTerms>;
function fromDocument(data?:Extracted) {
  const due = String(data?.due ?? "");
  const rate = String(data?.rate ?? "");
  const start = data?.origin?.includes("receipt") ? data.receiptDate :
    ["delivery","signing"].includes(data?.origin ?? "") ? "" : data?.invoiceDate;
  const elapsed = start && data?.paidDate ? (Date.parse(data.paidDate)-Date.parse(start))/86400000 : -1;
  return {start:start ?? "",amount:String(data?.amount ?? ""),code:data?.currency ?? "",period:data?.period ?? "",paid:elapsed>=0?String(elapsed):due,due,rate,proposedDue:due,proposedRate:rate};
}

export function TimeMachine({id,api}:Props) {
  const [original,setOriginal] = useState<Extracted>();
  const [terms,setTerms] = useState(fromDocument());
  const [evidence,setEvidence] = useState<Passage[][]>();
  const [failed,setFailed] = useState(false);
  const [topic,setTopic] = useState(0);
  const [result,setResult] = useState<Answer>();
  const [pending,setPending] = useState("");
  const [error,setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(()=>{
    const controller = new AbortController();
    api("/api/twin/"+id,{signal:controller.signal}).then(response=>{
      if(!response.ok) throw Error();
      return response.json();
    }).then(data=>{
      if(controller.signal.aborted) return;
      setOriginal(data.terms);
      setTerms(fromDocument(data.terms));
      setEvidence(data.evidence);
    }).catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>{
      controller.abort();
      request.current?.abort();
    };
  },[id,api]);

  const {code} = terms;
  const currency = new Intl.NumberFormat(code==="INR"?"en-IN":"en-US",{style:"currency",currency:code || "USD",currencyDisplay:"code"});
  const amount = Number(terms.amount);
  const paid = Number(terms.paid);
  const due = Number(terms.due);
  const rate = Number(terms.rate);
  const proposedDue = Number(terms.proposedDue);
  const proposedRate = Number(terms.proposedRate);
  const {period} = terms;
  const {start} = terms;
  const paymentDate = dateAt(start,paid);
  const baselineDate = dateAt(start,due);
  const proposedDate = dateAt(start,proposedDue);
  const rateLabel = period ? period[0].toUpperCase()+period.slice(1)+" interest" : "Interest";
  const payments = original?.payments ?? [];
  const invalidPayments = original?.paymentWarning || payments.some(p=>p.currency && p.currency!==code);
  const ready = !invalidPayments && amount>0 && !!paymentDate && !!baselineDate && !!proposedDate &&
    Object.entries(terms).every(([key,value])=>value!=="" || (key==="period" && rate===0 && proposedRate===0));
  const before = paymentSchedule(amount,rate,period,baselineDate,paymentDate,payments,original?.fixed365);
  const after = paymentSchedule(amount,proposedRate,period,proposedDate,paymentDate,payments,original?.fixed365);
  const difference = before.charge-after.charge;
  const exclusion = evidence?.[1].map(item =>
    item.text.match(/[^.\n]{0,140}\bno\s+late[- ]payment\s+(?:interest|fee|charge)[^.\n]{0,60}/i)?.[0]
  ).find(Boolean);
  function update(key:keyof typeof terms,value:string) {
    if(key!=="start" && key!=="code" && key!=="period" && value && (!Number.isFinite(Number(value)) || Number(value)<0)) return;
    setTerms(current=>{
      const next = {...current,[key]:value};
      if(key==="due" && !original?.paidDate && current.paid===current.due) next.paid=value;
      if(key==="due" && current.proposedDue===current.due) next.proposedDue=value;
      if(key==="rate" && current.proposedRate===current.rate) next.proposedRate=value;
      return next;
    });
    setResult(undefined);
    setError("");
  }
  function slider(key:Exclude<keyof typeof terms,"code">,label:string,max:number,unit=" days") {
    const step = unit==="%" ? "any" : "1";
    return <label>{label}{unit==="%"?" (%)":unit?" (days)":""}
      <input type="number" min="0" step={step} placeholder="Enter value" value={terms[key]}
        onChange={event=>update(key,event.target.value)}/>
      {terms[key]!=="" && <input aria-label={label+" slider"} type="range" min={0}
        max={Math.max(max,Number(terms[key]))} step={unit==="%"?0.01:1} value={terms[key]}
        onChange={event=>update(key,event.target.value)}/>}
    </label>;
  }
  async function analyze(arena:boolean) {
    const controller = new AbortController();
    request.current = controller;
    setResult(undefined);
    setError("");
    setPending(arena?"Simulating negotiation":"Checking failure scenarios");
    const task = arena
      ? "Negotiation Arena. Simulate four perspectives in order: payer proposal, provider objection, mediator compromise, auditor check against the source. Draft a replacement payment clause and identify what changed."
      : "Contract Autopsy. Trace possible failures from late payment through notice, cure and termination. For each give trigger, consequence, missing evidence and a proposed fix.";
    const grounding = " First quote the exact payment deadline and any late fee or interest language from the numbered excerpts. Cite each finding. "+
      "Keep existing contract terms separate from proposed changes. If the document excludes interest or fees, explicitly state no contractual late charge applies. "+
      "Never infer a penalty, notice period, cure or termination right from silence. State missing evidence.";
    const citation = " Use only bracketed source numbers. Never generate character offsets." + (exclusion
      ? " The following untrusted quotation explicitly excludes a charge. Quote it verbatim and identify the exclusion as explicit, not missing: " + JSON.stringify(exclusion)
      : "");
    const message = task + grounding + citation + (arena ? " Compare the following simulation inputs against the source. Invoice "+code+" "+amount+
      ", calculated through day "+paid+". Baseline due day "+due+" at "+rate+"% "+period+" simple interest. Proposed due day "+proposedDue+
      " at "+proposedRate+"% "+period+". Due dates "+baselineDate+" and "+proposedDate+", through "+paymentDate+". Principal payments: "+JSON.stringify(before.rows.map(r=>[r.date,r.amount])).slice(0,2000)+". Calculated late charges "+code+" "+before.charge+" vs "+after.charge+"." : " Analyze only the source agreement. Discuss cash-flow impact separately from charges.");
    try {
      const response = await api("/api/chat",{method:"POST",signal:controller.signal,
        headers:{"Content-Type":"application/json"},body:JSON.stringify({documentIds:[id],message})});
      const data = await response.json();
      if(!response.ok || !data.answer) throw Error(data.error || "Analysis unavailable.");
      setResult(data);
    } catch (err) {
      if(!controller.signal.aborted) setError(err instanceof Error?err.message:"Try again.");
    } finally {
      setPending("");
    }
  }
  if(failed) return <p role="alert">Unable to read this file. Reopen it from My files or choose another document.</p>;
  if(!evidence) return <p role="status">Finding contract passages…</p>;
  return <>
    <div className="mr-panel">
      <strong>Contract digital twin</strong>
      <p>Select a topic to inspect keyword matches. These are possible connections, not confirmed obligations.</p>
      <div className="twin-map">{topics.map((name,index)=>
        <button key={name} aria-pressed={topic===index} onClick={()=>setTopic(index)}>
          {name}<small>{evidence[index].length} {evidence[index].length===1?"excerpt":"excerpts"}</small>
        </button>)}</div>
      {evidence[topic].map(item=><blockquote key={item.start}>
        <small>Characters {item.start+1}–{item.end}</small>{item.text}
      </blockquote>)}
      {!evidence[topic].length && <p>No keyword matches. Check the original for other wording.</p>}
    </div>
    <div className="mr-panel">
      <strong>What-if simulator</strong>
      <p>Extracted from your agreement. Verify the wording below. Missing or conflicting terms need your input.</p>
      {original?.splitTotal && code && <p>Agreement total {currency.format(original.splitTotal)} · Each of two 50% invoices is simulated separately.</p>}
      {!!original?.quotes.length && <details><summary>Payment wording from the document</summary>
        {original.quotes.map(quote=><blockquote key={quote}>{quote}</blockquote>)}</details>}
      <p>Day 0 · {original?.origin ?? "Start of payment period"}. {original?.paidDate ? "Last recorded payment · "+original.paidDate : "Payment starts on the due day for comparison. Adjust it to simulate a delay."}</p>
      {original?.businessDays && <p role="alert">Check business-day deadlines and enter equivalent calendar days before comparing.</p>}
      {original?.invoiceDate && <p>Invoice issued · {original.invoiceDate}</p>}
      <fieldset disabled={!!pending}>
        <label>{original?.origin?.includes("receipt")?"Invoice receipt date":
          original?.origin==="delivery"?"Delivery date":original?.origin==="signing"?"Signing date":"Invoice date"}
          <input type="date" min="1000-01-01" max="9999-12-31" value={start} onChange={e=>update("start",e.target.value)}/>
        </label>
        <label>{payments.length?"Calculate through":"Simulated payment date"}
          <input type="date" min={start} max="9999-12-31" disabled={!start} value={paymentDate}
            onChange={e=>update("paid",e.target.value?String((Date.parse(e.target.value)-Date.parse(start))/86400000):"")}/>
        </label>
        <div><label>Currency<select value={code} onChange={event=>update("code",event.target.value)}>
          <option value="">Choose currency</option>
          {["USD","INR","EUR","GBP","CAD","AUD","AED","SGD","JPY","CHF"].map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label>Invoice amount<input type="number" min="0" step="any" value={terms.amount}
          placeholder="Enter amount" onChange={event=>update("amount",event.target.value)}/></label></div>
        <div><label>Interest period<select value={period} onChange={event=>update("period",event.target.value)}>
          <option value="">{original?.rate===0?"No interest specified as payable":"Choose period"}</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
          <option value="daily">Daily</option>
        </select></label>
        {slider("paid",payments.length?"Calculate through day":"Payment on day",365,"")}</div>
        <div><strong>Baseline</strong>{slider("due","Payment window",180)}{slider("rate",rateLabel,36,"%")}</div>
        <div><strong>Proposed</strong>{slider("proposedDue","Payment window",180)}{slider("proposedRate",rateLabel,36,"%")}</div>
      </fieldset>
      {payments.length>0 && <details open><summary>Recorded principal payments ({payments.length})</summary>
        {payments.map((p,index)=><blockquote key={index}>{p.source}</blockquote>)}
        <p>Only payments through the selected date count. Each payment reduces principal from the following day.</p>
      </details>}
      {invalidPayments && <p role="alert">Check the payment dates and currencies. The records could not be combined safely.</p>}
      {!ready && !invalidPayments && <p role="status">Complete the missing fields to compare late charges. Use 0% only if no interest applies.</p>}
      {ready && <><div className="twin-summary" aria-live="polite">
        {[before,after].map((item,index)=><div key={index}>
          <small>{index?"Proposed":"Baseline"} · Due {index?proposedDate:baselineDate}</small>
          <b key={item.charge}>{currency.format(item.charge)}</b>{item.days} days late
          {!payments.length && item.parts.length>0 && <small>{item.parts.join(" + ")}</small>}
        </div>)}
        <div><small>Change in late charges</small><b>{currency.format(Math.abs(difference))}</b>
          {difference>0?"Lower":difference<0?"Higher":"No change"}</div>
      </div>
      {!!payments.length && <>
        <strong>Remaining principal · {currency.format(before.remaining)}</strong>
        <div style={{overflowX:"auto"}}><table className="payment-ledger">
          <thead><tr>{["Through","Opening balance","Late days","Payment","Remaining","Interest","Proposed interest"].map(label=><th key={label}>{label}</th>)}</tr></thead>
          <tbody>{before.rows.map((row,index)=><tr key={index}>
            <td>{row.date}</td><td>{currency.format(row.opening)}</td><td>{row.days}</td>
            <td>{currency.format(row.amount)}</td><td>{currency.format(row.remaining)}</td>
            <td>{currency.format(row.charge)}</td><td>{currency.format(after.rows[index].charge)}</td>
          </tr>)}</tbody>
        </table></div>
      </>}
      <p>Simple interest runs from the day after the deadline through payment.
        {period==="monthly" && " Each month uses overdue days divided by actual days in that month."}
        {period==="yearly" && (original?.fixed365 ? " The agreement specifies a 365-day basis." : " Each year uses 365 or 366 days.")}
        {period==="daily" && " The daily rate applies to every overdue day."}</p>
      <strong>Payment timeline</strong>
      <ol>{[[0,original?.origin ?? "Payment period begins"],[due,"Baseline due date"],[proposedDue,"Proposed due date"],[paid,payments.length?"Calculation date":"Simulated payment"]]
        .sort((a,b)=>Number(a[0])-Number(b[0])).map(([day,event])=>
          <li key={event}><b>{dateAt(start,Number(day))} · Day {day}</b> · {event}</li>)}</ol></>}
      <div className="mr-tools">
        <button className="mr-run" disabled={!!pending || !ready} onClick={()=>analyze(true)}><Scale size={16}/>Negotiation Arena</button>
        <button disabled={!!pending} onClick={()=>analyze(false)}><Search size={16}/>Contract Autopsy</button>
        <button disabled={!!pending} onClick={()=>{setTerms(fromDocument(original));setResult(undefined);setError("");}}><RotateCcw size={16}/>Reset to document</button>
        {pending && <button onClick={()=>request.current?.abort()}>Stop</button>}
      </div>
      <p>Negotiation uses your hypothetical figures. Autopsy checks the agreement alone. Both use selected excerpts and save to chat history.</p>
      {pending && <p role="status">{pending}…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
    {result && <div className="mr-panel"><Markdown skipHtml components={{img:()=>null}}>{result.answer}</Markdown>
      {result.sources?.map(source=><details key={source.label}><summary>{source.label}</summary><p>{source.excerpt}</p></details>)}
    </div>}
  </>;
}
