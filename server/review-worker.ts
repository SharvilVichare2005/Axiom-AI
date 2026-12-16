import { splitLegalText } from "./legal-splitter.js";
import { executeLangGraph, type AxiomState } from "./langgraph-engine.js";
import type { ModelConfig } from "./langgraph-engine.js";

export type ReviewJob = {
  runId: string;
  documentName: string;
  text: string;
  playbook: AxiomState["playbook"];
  perspective: AxiomState["perspective"];
  model?: ModelConfig;
};

// Workers have no database connection. The API owns authorization and commits.
export function analyze(job: ReviewJob) {
  const chunks = splitLegalText(job.text);
  return executeLangGraph({
    contract_id: job.runId,
    document_name: job.documentName,
    chunks,
    playbook: job.playbook,
    perspective: job.perspective,
    extracted_clauses: [],
    risk_assessments: [],
    judge_verdicts: [],
    hitl_queue: [],
    human_decisions: {},
    status: "pending",
    step_logs: [{
      timestamp: new Date().toISOString(),
      agent: "Extraction Agent",
      action: "Ingestion & Semantic Splitting",
      details: `Document split into ${chunks.length} sections.`,
    }],
  }, job.model);
}
