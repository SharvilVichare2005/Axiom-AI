import { z } from "zod";

export const findingSchema = z.object({
  findings:z.array(z.object({
    source:z.number().int(),
    quote:z.string().min(1),
    finding:z.string().min(1),
    risk:z.string(),
  })).max(16),
});

export type Finding = z.infer<typeof findingSchema>["findings"][number];
export type Passage = {id:number; text:string; name:string; start:number; documentId:number};
const normalize = (value:string)=>value.replace(/\s+/g," ").trim();

export function checkFinding(item:Finding, passages:Passage[], stage:number, risks:Finding[]) {
  const source = passages.find(p=>p.id===item.source);
  const quote = normalize(item.quote);
  const finding = normalize(item.finding);
  if (!source || quote.length<8 || !normalize(source.text).includes(quote) || !finding) return false;
  if (/\b(?:penalt(?:y|ies)|fines?)\b/i.test(finding) && !/\b(?:penalt(?:y|ies)|fines?)\b/i.test(quote)) return false;
  // Reject role reversals and unsupported remedies even when the model approves them.
  if (/\b(?:payment|invoice|interest)\b/i.test(quote)) {
    if (/\bpayee\s+(?:(?:shall|must|should|will|to)\s+)?(?:make (?:the )?payment|pay\b)|\bpayer\s+(?:(?:shall|must|should|will|may|not)\s+)*charge\b/i.test(finding)) return false;
    if (/\b(?:penalt(?:y|ies)|fines?|waiv\w*|unenforceable|not enforceable|not binding)\b/i.test(finding) && !/penalt|fine\b|waiv|enforce|binding/i.test(quote)) return false;
    if (/\binterest\b/i.test(quote) && /(?:no |remove |eliminate |without |cancel |not charge )(?:any )?(?:late payment )?interest/i.test(finding) && !/waiv|no interest|interest.free/i.test(quote)) return false;
    if (/\d+(?:\.\d+)?\s*%/.test(finding)) {
      const period=(v:string)=>/per annum|annual|yearly|per year/i.test(v)?"year":/monthly|per month/i.test(v)?"month":"";
      if(period(finding) && period(finding)!==period(quote)) return false;
    }
  }
  // A quoted amount or due date alone does not describe adverse exposure.
  if(stage===2 && /\b(?:amount|date|deadline|fee|price) (?:is|was) (?:fixed |set )?(?:at|on|for)\b/i.test(finding)
      && !/\b(?:could|may(?!\s+\d)|might|unless|without|expos\w*|miss\w*|penalt\w*|risk of)\b/i.test(finding))return false;
  if (stage===3 && !risks.some(r=>r.risk===item.risk && r.source===item.source)) return false;
  if(stage===3){
    const action=item.finding.split("\n\n")[0].trim();
    const newTerms=[
      /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty|sixty|ninety)\s+(?:(?:business|calendar|working)\s+)?(?:days?|weeks?|months?|years?|percent)\b/gi,
      /\b(?:payment guarantee|guarantee of payment|monthly invoic\w*|milestone payments?|upon completion|on completion|upon receipt of (?:an? |the )?invoice)\b/gi,
    ];
    for(const pattern of newTerms){
      if(action.match(pattern)?.some(term=>!quote.toLowerCase().includes(term.toLowerCase()))) return false;
    }
    if(action.length<25 || action.split(/\s+/).length<5 || action.endsWith("?")) return false;
    if(!risks.some(r=>r.risk===item.risk && normalize(r.quote)===quote && normalize(r.finding)!==action)) return false;
    if(/without pay/i.test(quote) && !/pay|compensat|remunerat|fee/i.test(action)) return false;
  }else{
    // Require express support for conditions that change the original obligation.
    const conditions=[
      /\bcompound\w*/i, /\b(?:upon|after|on|at|following)\s+(?:termination|completion|payment|delivery)/i,
      /\b(?:constitutes? (?:a )?breach|regardless of|unconditional\w*|absolute obligation)\b/i,
      /\b(?:trigger\w*|issuance)\b/i, /\b(?:intellectual property|ownership)\b/i,
    ];
    if(conditions.some(pattern=>pattern.test(finding) && !pattern.test(quote))) return false;
  }
  if(/<YEAR>/i.test(quote) && /replac|fill|insert|substitut/i.test(finding)) return false;
  const amounts=(value:string)=>value.replaceAll(",","").toLowerCase();
  for(const term of amounts(finding).match(/\b(?:usd|eur|inr|gbp|aud|cad|jpy)\b|[$\u20ac\u00a3\u20b9]|\d+\s+(?:day|week|month|year)s?\b|\b\d{1,2}\s+[a-z]+\s+\d{4}\b/g) ?? []){
    if(!amounts(quote).includes(term)) return false;
  }
  if(stage!==3 && /invoice receipt|receipt of (?:an? |the )?invoice|receiv\w* (?:an? |the )?invoice/i.test(finding) && !/recei/i.test(quote)) return false;
  if(/%/.test(finding) && ((/month/i.test(finding) && !/month/i.test(quote)) || (/year|annual/i.test(finding) && !/year|annual/i.test(quote)))) return false;
  if(/copyright/i.test(source.text) && /must be filled|must (?:fill|replace)|without restriction|complete exclusion of liability|excluded from all liability|excludes all liability|no liability whatsoever/i.test(finding)) return false;
  const facts = finding.replace(/\bR\d+\b/g,"");
  if (/\[\d+\]|https?:\/\/|<[^>]+>/.test(facts)) return false;
  for (const number of facts.match(/\d[\d,]*(?:\.\d+)?%?/g) ?? []) {
    if (!quote.replaceAll(",","").match(/\d+(?:\.\d+)?%?/g)?.includes(number.replaceAll(",",""))) return false;
  }
  if (/\b(no (?:legal )?recourse|cannot (?:claim|sue|seek damages)|all avenues|guaranteed|invalidates? the license|automatically void|legally unenforceable)\b/i.test(finding)) return false;
  if (/copyright/i.test(source.text) && /(?:copyright\s+\d|replace .*placeholder|fill .*placeholder|acme corp)/i.test(finding)) return false;
  if (/transfer|release|handover/i.test(finding) && /receipt of (?:the )?(?:final )?invoice|invoice receipt/i.test(finding)) return false;
  if (stage===3 && /terminate|termination/i.test(quote) && /without pay/i.test(quote) &&
      !/pay|compensat|remunerat|fee/i.test(finding)) return false;
  return true;
}

export function renderFinding(item:Finding,stage:number) {
  const label=["Overview","Clause","Potential risk","Proposed change"][stage];
  const id=item.risk ? item.risk+" · " : "";
  return "### "+id+label+"\n"+item.finding.split("\n\n").map(normalize).join("\n\n")+"\n\n> "+normalize(item.quote)+" ["+item.source+"]";
}

// Account for every sentence even when the model skips an obligation.
export function uncovered(passages:Passage[],findings:Finding[]) {
  const lines:string[]=[];
  for (const passage of passages) {
    const quotes=findings.filter(f=>f.source===passage.id).map(f=>normalize(f.quote));
    for (const sentence of passage.text.split(/\n+|(?<=[.!?])\s+/).map(normalize)) {
      if (sentence && !quotes.some(q=>q.includes(sentence)))
        lines.push("> "+sentence+" ["+passage.id+"]");
    }
  }
  return lines;
}

// Independent candidates for high-impact wording. They go through the same
// quote checks and model audit, including review of exceptions in the batch.
export function explicitRisks(passages:Passage[]): Finding[]{
  const rules:[RegExp,string][]=[
    [/\bmay terminate (?:immediately )?without paying for completed work\b/i,
      "High risk: The provider could lose payment for completed work if the client exercises this termination right."],
    [/^Late interest is \d+(?:\.\d+)?% per (?:month|year) on outstanding principal\b/i,
      "Financial risk: The payer could incur additional interest while principal remains overdue."],
    [/\bmust transfer all source files\b/i,
      "Delivery risk: The provider could lose leverage if files are handed over before payment. Check whether other terms protect the provider."],
    [/copyright notice and this permission notice shall be included in all copies/i,
      "Compliance risk: A distributor could omit required notices when sharing copies of the software."],
  ];
  const results:Finding[]=[];
  for(const p of passages){
    // Keep wrapped lines together, but separate PDF headings from clause text.
    const lines=p.text.replace(/(?:^|\n)[ \t]*(?:Payment|Interest|Fees|Payment terms|Late interest|Late payment interest)\s*\n(?=The invoice amount is |Payment is due |Late payment interest is )/gi,"\n");
    for(const quote of lines.split(/(?<=[.!?])\s+|\n(?=The invoice amount is |Payment is due |Late payment interest is )/).map(normalize)){
      if(/\b(?:unless|except|notwithstanding|may not|must not|does not|cannot)\b/i.test(quote)) continue;
      for(const [pattern,finding] of rules){
        if(pattern.test(quote)) results.push({source:p.id,quote,finding,risk:""});
      }
    }
  }
  return results;
}

// Exact, standalone clauses only. Leave exceptions and unfamiliar wording to
// the general reviewer. Never infer the receipt event or invent a tax rate.
export function paymentEvidence(passages:Passage[],stage:number,risks:Finding[]):Finding[]{
  const out:Finding[]=[];
  for(const p of passages){
    // Keep wrapped lines together, but separate PDF headings from clause text.
    const lines=p.text.replace(/(?:^|\n)[ \t]*(?:Payment|Interest|Fees|Payment terms|Late interest|Late payment interest)\s*\n(?=The invoice amount is |Payment is due |Late payment interest is )/gi,"\n");
    for(const quote of lines.split(/(?<=[.!?])\s+|\n(?=The invoice amount is |Payment is due |Late payment interest is )/).map(normalize)){
      const amount=/^The invoice amount is ([A-Z]{3} [\d,]+(?:\.\d+)?) excluding taxes\.$/.exec(quote);
      const due=/^Payment is due within (\d+ (?:calendar|business) days) of receipt\.$/i.exec(quote);
      const rate=/^Late payment interest is (\d+(?:\.\d+)?% (?:per annum|per month)), calculated as simple interest on the unpaid amount using a (36[056]-day year)\.$/i.exec(quote);
      const wording=amount?[
        `Invoice amount: ${amount[1]}, excluding taxes.`,
        `The stated ${amount[1]} excludes taxes. Confirm applicable taxes separately.`,
        "The payer could underestimate the total if applicable taxes are omitted.",
        "The parties should itemize applicable taxes separately from the invoice amount before payment.\n\nCheck: Does the total reconcile with the tax breakdown?"
      ]:due?[
        `Payment is due within ${due[1]} of receipt.`,
        `Count ${due[1]} from receipt. Confirm what must be received and how receipt is documented.`,
        "The payer could miss the deadline if the parties disagree about when receipt occurred.",
        `The parties should record the receipt event and date in writing and confirm the payment deadline within the stated ${due[1]} of receipt.\n\nCheck: Do both parties agree on the due date?`
      ]:rate?[
        `Late payment: ${rate[1]} simple interest on the unpaid amount using a ${rate[2]}.`,
        `Apply ${rate[1]} as simple interest to the unpaid balance using a ${rate[2]}.`,
        `The payer could be overcharged if ${rate[1]} is applied to amounts already paid.`,
        `The parties should reconcile payments and calculate simple interest at ${rate[1]} only on the unpaid amount using a ${rate[2]}.\n\nCheck: Does the calculation reflect each payment?`
      ]:null;
      if(!wording)continue;
      const risk=risks.find(r=>r.source===p.id && normalize(r.quote)===quote);
      if(stage===3 && !risk)continue;
      out.push({source:p.id,quote,risk:risk?.risk??"",finding:wording[stage]});
    }
  }
  return out;
}

// A bounded, verbatim index, independent of the model's approval decisions.
export function numericIndex(passages:Passage[]){
  const rows:string[]=[];
  for(const p of passages){
    for(const sentence of p.text.split(/(?<=[.!?])\s+|\n\s*\n/).map(normalize)){
      if(!/(?:\b(?:INR|USD|GBP|EUR)\s*[\d,]+|[$\u20ac\u00a3\u20b9]\s*\d|\d\s*%|\d+\s+(?:(?:business|calendar|working)\s+)?(?:hours?|days?|weeks?|months?|years?)\b)/i.test(sentence))continue;
      if(rows.length===24)return rows.concat("Additional figures may appear in the original.");
      rows.push("> "+sentence+" ["+p.id+"]");
    }
  }
  return rows;
}
