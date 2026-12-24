import test from "node:test";
import assert from "node:assert/strict";
import { splitLegalText } from "./legal-splitter.js";
import { DEFAULT_PLAYBOOK_RULES, matchPlaybookRule } from "./legal-playbook.js";
import {
  executeLangGraph,
  resumeLangGraphWithDecision,
  type AxiomState,
  type HumanDecision,
} from "./langgraph-engine.js";
import { generateRiskMatrixCsv } from "./excel-export.js";
import type { AppConfig } from "./config.js";

const mockConfig: AppConfig = {
  NODE_ENV: "test",
  PORT: 8787,
  HOST: "127.0.0.1",
  DATA_DIR: "./data",
  UPLOAD_DIR: "./data/uploads",
  DATABASE_PATH: "./data/axiom.sqlite",
  OLLAMA_BASE_URL: "http://127.0.0.1:11434",
  OLLAMA_MODEL: "llama3.1:latest",
  OLLAMA_DRAFT_MODEL: "qwen2.5:7b-instruct",
  OLLAMA_TIMEOUT_MS: 30000,
  OLLAMA_NUM_GPU: -1,
  MAX_UPLOAD_MB: 20,
  TRUST_PROXY: "false",
  SCAN_UPLOADS: "disabled",
  CLAMAV_PORT: 3310,
};

test("Semantic Legal Text Splitter respects legal boundaries, provisos, and cross-references", () => {
  const sampleContract = `
AGREEMENT FOR PURCHASE AND SALE
ARTICLE XII: TERMINATION
Section 12.4 Termination on Assignment
Party A may terminate this Agreement upon an Assignment Event;
Provided, however, that an internal corporate reorganization shall not constitute an Assignment Event.
Further provided that notice shall be served within thirty (30) days.
(a) In such event, all licenses granted herein shall terminate;
(b) Counterparty shall return all proprietary materials.

ARTICLE I: DEFINITIONS
Section 1.2 Assignment Event
"Assignment Event" shall mean any transaction described in Schedule B.

SCHEDULE B
Permitted and Prohibited Transfers
Any transfer of more than 50% voting rights or merger shall constitute a Change of Control.
`;

  const chunks = splitLegalText(sampleContract);

  assert.ok(chunks.length >= 2, "Should split contract into chunks");

  // Verify proviso preservation
  const terminationChunk = chunks.find((c) =>
    c.text.includes("Section 12.4 Termination on Assignment"),
  );
  assert.ok(terminationChunk, "Must find termination section");
  assert.ok(
    terminationChunk.text.includes("Provided, however, that an internal corporate reorganization"),
    "Proviso must not be split from parent obligation (Rule 1)",
  );
  assert.ok(
    terminationChunk.text.includes("(a) In such event") &&
      terminationChunk.text.includes("(b) Counterparty shall return"),
    "Enumerated subclauses must remain with parent sentence (Rule 2)",
  );

  // Verify heading path injection
  assert.ok(
    terminationChunk.text.startsWith("[ARTICLE XII"),
    "Chunk must prepend hierarchical heading path (Rule 4)",
  );

  // Verify cross-reference and defined term extraction
  const definitionsChunk = chunks.find((c) =>
    c.text.includes("Section 1.2 Assignment Event"),
  );
  assert.ok(definitionsChunk, "Must find definitions section");
  assert.ok(
    definitionsChunk.defined_terms.includes("Assignment Event"),
    "Must detect defined term 'Assignment Event'",
  );
  assert.ok(
    definitionsChunk.xref_links.some((l) => l.includes("Schedule B")),
    "Must extract cross-reference link to 'Schedule B'",
  );
});

test("Playbook engine correctly matches Table IV rules", () => {
  const autoTermMatch = matchPlaybookRule(
    "Change of Control occurs",
    "automatic termination of all rights forthwith",
    DEFAULT_PLAYBOOK_RULES,
  );
  assert.equal(autoTermMatch.recommendedSeverity, "Critical");
  assert.equal(autoTermMatch.matchedRule?.id, "rule_auto_term");

  const consentMatch = matchPlaybookRule(
    "Proposed merger or assignment",
    "requires prior written consent of counterparty",
    DEFAULT_PLAYBOOK_RULES,
  );
  assert.equal(consentMatch.recommendedSeverity, "High");
  assert.equal(consentMatch.matchedRule?.id, "rule_counterparty_consent");

  const noticeOnlyMatch = matchPlaybookRule(
    "Closing of transaction",
    "promptly notify counterparty in writing within 10 days post-closing",
    DEFAULT_PLAYBOOK_RULES,
  );
  assert.equal(noticeOnlyMatch.recommendedSeverity, "Low");
  assert.equal(noticeOnlyMatch.matchedRule?.id, "rule_notice_only");
});

test("LangGraph Multi-Agent Engine: Resolving Nested Definitions (Case Study Section X)", async () => {
  const contractText = `
ARTICLE XII: TERMINATION
Section 12.4 Assignment Rights
This Agreement may be terminated by Party A upon an Assignment Event.
Provided, however, that notice is delivered in writing.

ARTICLE I: DEFINITIONS
Section 1.2 Definition of Assignment Event
"Assignment Event" means any transaction described in Schedule B.

SCHEDULE B: REORGANIZATIONS
A transfer of more than 50% voting rights or statutory merger.
`;

  const chunks = splitLegalText(contractText);

  const initialState: AxiomState = {
    contract_id: "test_case_study",
    document_name: "Adversarial_M&A_Agreement.pdf",
    chunks,
    playbook: DEFAULT_PLAYBOOK_RULES,
    perspective: "buyer",
    extracted_clauses: [],
    risk_assessments: [],
    judge_verdicts: [],
    hitl_queue: [],
    human_decisions: {},
    status: "pending",
    step_logs: [],
  };

  const finalState = await executeLangGraph(initialState, mockConfig);

  // 1. Extraction Agent verified
  assert.ok(
    finalState.extracted_clauses.length > 0,
    "Extraction Agent must identify Section 12.4",
  );

  // 2. Risk Agent & Multi-Hop Resolution verified
  assert.ok(finalState.risk_assessments.length > 0, "Risk Agent must produce assessment");
  const risk = finalState.risk_assessments[0];
  assert.ok(
    risk.nested_definition_trace.length >= 2,
    "Risk Agent must trace cross-reference from Section 12.4 to Schedule B",
  );
  assert.ok(
    risk.nested_definition_trace.some((t) => t.action.includes("Schedule B")),
    "Trace must record recursive lookup for Schedule B",
  );

  // 3. Judge Agent verified
  assert.ok(finalState.judge_verdicts.length > 0, "Judge Agent must produce verdict");
  assert.ok(
    finalState.judge_verdicts[0].is_grounded,
    "Judge Agent grounding check must pass",
  );

  // 4. Synthesis Agent verified
  assert.ok(finalState.report, "Synthesis Agent must generate final report");
  assert.ok(
    finalState.report.risk_matrix.length > 0,
    "Risk matrix must contain verified finding",
  );

  // 5. Excel CSV Export verified
  const csv = generateRiskMatrixCsv(finalState.report);
  assert.ok(csv.includes("RISK EVALUATION MATRIX"), "CSV must include risk matrix table");
  assert.ok(csv.includes("Termination"), "CSV must include termination details");
});

test("LangGraph HITL Gate: Suspends on ambiguous clause (kappa < 0.85) and resumes on attorney ruling", async () => {
  const contractText = `
ARTICLE V: COVENANTS
Section 5.1 Operational Restrictions
The Company covenants that a material change in operational control or substantial management shift shall require prior approval.
`;

  const chunks = splitLegalText(contractText);

  const initialState: AxiomState = {
    contract_id: "test_hitl_run",
    document_name: "Ambiguous_Contract.docx",
    chunks,
    playbook: DEFAULT_PLAYBOOK_RULES,
    perspective: "buyer",
    extracted_clauses: [],
    risk_assessments: [],
    judge_verdicts: [],
    hitl_queue: [],
    human_decisions: {},
    status: "pending",
    step_logs: [],
  };

  // Run graph -> Must pause at HITL gate because "material change" is ambiguous
  const pausedState = await executeLangGraph(initialState, mockConfig);

  assert.equal(
    pausedState.status,
    "hitl_required",
    "Graph must suspend execution when confidence falls below 0.85",
  );
  assert.ok(
    pausedState.hitl_queue.length > 0,
    "Clause must be placed in attorney HITL review queue",
  );

  const hitlItem = pausedState.hitl_queue[0];
  assert.ok(
    hitlItem.judge_uncertainty_reason.includes("material"),
    "Judge uncertainty must mention ambiguous qualitative standard ('material')",
  );

  // Attorney logs into dashboard and submits binding determination:
  const attorneyRuling: HumanDecision = {
    item_id: hitlItem.risk_assessment_id,
    decision: "confirm",
    final_severity: "High",
    attorney_notes: "Counsel confirms this constitutes a High severity consent blocker under deal structure.",
    attorney_name: "Senior Partner",
    decided_at: new Date().toISOString(),
  };

  const resumedState = await resumeLangGraphWithDecision(pausedState, attorneyRuling);

  assert.equal(
    resumedState.status,
    "completed",
    "Graph must advance to completion after attorney resolution",
  );
  assert.equal(resumedState.hitl_queue.length, 0, "HITL queue must be cleared");
  assert.ok(resumedState.report, "Synthesis report must be generated");

  const finding = resumedState.report.risk_matrix[0];
  assert.equal(
    finding.verification_source,
    "Attorney HITL Ruling",
    "Provenance must record that finding was verified by attorney ruling",
  );
  assert.equal(finding.severity, "High");
});

import { reviewGraph } from "./member-review.js";

test("Clause clash retrieves both payment terms and precedence evidence", async () => {
  const result = await reviewGraph.invoke({mode:"clash",docs:[
    {id:1,name:"Contract",text:"Payment due in 30 days."},
    {id:2,name:"Schedule",text:"Payment due in 60 days. Schedule supersedes prior terms."},
  ]});
  assert.deepEqual(result.evidence.map(e=>e.documentId),[1,2]);
  assert.equal(result.exceptions[0].documentId,2);
  assert.match(result.instruction,/BOTH/);
});

test("Personal review modes target different terms",async()=>{
  const docs=[{id:1,name:"Deal",text:"Consent before closing."},{id:2,name:"Build",text:"Retention after completion."}];
  for(const mode of ["acquisition","construction"] as const){
    const result=await reviewGraph.invoke({mode,docs});
    assert.deepEqual(result.evidence.map(e=>e.documentId),[mode==="acquisition"?1:2]);
  }
});

import { runReview } from "./member-review.js";
import {checkFinding, explicitRisks} from "./evidence-check.js";

test("four agents verify quotations, withhold rejected claims and flag omitted clauses",async()=>{
  const quote="Payment due within seven days.";
  const prompts:string[]=[];
  const report=await runReview("full",[{id:1,name:"Terms",text:quote+" Late interest is 1% monthly."}],async(_,prompt)=>{
    prompts.push(prompt);
    if(prompt.includes("Candidates:")) return '{"approved":[1]}';
    if(prompts.length===7) return JSON.stringify({solutions:["Require payment within seven days","Payment deadline applies","Rejected claim"].map(proposedWording=>({proposedWording,verificationQuestion:"Who pays?",risk:"R1"}))});
    const item={source:1,quote,finding:"Payment deadline applies",risk:""};
    return JSON.stringify({findings:[item,{...item,finding:"Rejected claim"},{...item,quote:"Payment is optional."}]});
  },()=>{},new AbortController().signal);
  assert.equal(prompts.length,8);
  assert.match(prompts[6],/Payment deadline applies/);
  for(const section of report.sections){
    assert.match(section,/1 source-linked findings .* 2 withheld/);
    assert.doesNotMatch(section,/Rejected claim|optional/);
  }
  assert.match(report.sections[1],/Original text needing review.*Late interest is 1% monthly/s);
  assert.match(report.sections[3],/R1 .*Proposed change/);
});

test("reject unsupported numbers, wrong source and unmatched remedies",()=>{
  const quote="Interest is 1% per month.";
  const sources=[{id:1,name:"Terms",start:0,documentId:1,text:quote}];
  const item={source:1,quote,finding:"Confirm interest is 1% per month",risk:"R1"};
  assert.ok(checkFinding(item,sources,3,[{...item,finding:"Interest expense"}]));
  for(const change of [{finding:"Confirm interest is 1% annually"},{source:2},{risk:"R2"},{finding:"Confirm interest is 12% per month"}])
    assert.equal(checkFinding({...item,...change},sources,3,[item]),false);
});

test("invalid model output fails closed and later batches remain visible",async()=>{
  const text=("Ordinary payment terms. ".repeat(360))+"Final exception applies.";
  const report=await runReview("full",[{id:1,name:"Terms",text}],async()=> "bad JSON",()=>{},new AbortController().signal);
  assert.ok(report.sources.length>5);
  assert.match(report.sections[1],/Final exception applies/);
  assert.ok(report.sections.every(s=>s.includes("No findings passed")));
});

test("reject unsupported timing, compounding, currency and one-word solutions",()=>{
  for(const [quote,finding] of [
    ["Cedar Studio must transfer all source files.","Transfer upon termination."],
    ["Interest is 1% per month on principal.","Interest is compounding."],
    ["Payment is INR 500.","Payment is USD 500."],
    ["Payment within 15 days.","Payment within 15 weeks."],
  ]){
    const source={id:1,name:"Test",start:0,documentId:1,text:quote};
    const item={source:1,quote,finding,risk:"R1"};
    assert.equal(checkFinding(item,[source],2,[]),false);
    assert.equal(checkFinding({...item,finding:"Negotiate\n\nCheck: Is this a complete solution?"},[source],3,[item]),false);
  }
});

test("explicit risks are grounded and exception language is not auto-classified",()=>{
  const text="Late interest is 1% per month on outstanding principal. Buyer may terminate immediately without paying for completed work. Vendor must transfer all source files unless payment is disputed.";
  const sources=[{id:1,name:"Terms",start:0,documentId:1,text}];
  const risks=explicitRisks(sources);
  assert.equal(risks.length,2);
  assert.ok(risks.every(item=>checkFinding(item,sources,2,[])));
});

test("a heading before a termination clause does not duplicate the model risk",async()=>{
  const quote="Buyer may terminate immediately without paying for completed work.";
  const result=await runReview("full",[{id:1,name:"Terms",text:"Termination\\n"+quote}],async(_,prompt)=>{
    if(prompt.includes("Candidates:")) return JSON.stringify({approved:[1,2]});
    return JSON.stringify({findings:[{quote,source:1,risk:"",finding:"Buyer may end the agreement."}]});
  },()=>{},new AbortController().signal);
  assert.match(result.sections[2],/1 source-linked/);
  assert.match(result.sections[2],/could lose payment/);
  assert.match(result.sections[3],/R1 needs a manually reviewed solution/);
});

test("solutions cannot silently substitute a deadline, schedule or guarantee",()=>{
  const quote="Payment is due within 15 days of invoice date.";
  const source={id:1,name:"Terms",start:0,documentId:1,text:quote};
  const risk={source:1,quote,finding:"Payment delay",risk:"R1"};
  for(const finding of ["Require payment within five business days.","Pay via monthly invoices reflecting actual progress.","Transfer files after payment or a payment guarantee."]){
    assert.equal(checkFinding({...risk,finding},[source],3,[risk]),false);
  }
});
