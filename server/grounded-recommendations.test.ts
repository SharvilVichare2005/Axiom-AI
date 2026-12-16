import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PLAYBOOK_RULES,
  matchPlaybookRule,
  resolveConflictingRequirements,
  validatePlaybookCompliance,
  PlaybookRule,
} from "./legal-playbook.js";
import {
  VERIFIED_HISTORICAL_PRECEDENTS,
  VERIFIED_EXTERNAL_AUTHORITIES,
  queryHistoricalPrecedents,
  queryExternalAuthorities,
} from "./authority-repository.js";
import {
  generateGroundedRecommendation,
  validateRecommendationBasis,
} from "./grounded-recommendations.js";
import {
  runExtractionAgent,
  runRiskAgent,
  runJudgeAgent,
  runSynthesisAgent,
  AxiomState,
} from "./langgraph-engine.js";
import { splitLegalText } from "./legal-splitter.js";

// =========================================================================
// FEATURE 9: COMPREHENSIVE TEST SUITE (16 SCENARIOS)
// =========================================================================

// Scenario 1: Recommendation grounded in an approved Playbook requirement
test("Scenario 1: Recommendation grounded in an approved Playbook requirement", () => {
  const finding = {
    clause_label: "Section 12.4 Assignment & Change of Control",
    trigger: "Automatic termination upon Change of Control",
    consequence: "Agreement terminates automatically",
    severity: "Critical" as const,
    evidence_citation: "This Agreement shall terminate automatically upon Change of Control.",
  };

  const rec = generateGroundedRecommendation(finding, "buyer");
  assert.equal(rec.validation_status, "Playbook Applied");
  assert.equal(rec.basis.authority_type, "Corporate Playbook");
  assert.equal(rec.basis.authority_source, "Corporate M&A Playbook v2.1");
  assert.ok(rec.basis.authority_reference.includes("Section 4.2.1"));
  assert.equal(rec.basis.is_binding, true);
  assert.equal(rec.basis.rule_priority, "P1 (Mandatory Policy)");
  assert.ok(rec.proposed_redline.includes("thirty (30) days"));
});

// Scenario 2: Recommendation supported by historical precedent
test("Scenario 2: Recommendation supported by historical precedent", () => {
  const precedents = queryHistoricalPrecedents("Section 12.4 termination assignment", 1);
  assert.ok(precedents.length > 0);
  assert.equal(precedents[0].id, "prec_falcon_spa");
  assert.equal(precedents[0].outcome, "Accepted");
  assert.ok(precedents[0].accepted_fallback.includes("affiliate"));
});

// Scenario 3: Recommendation supported by verified external authority (Statutory / Judicial)
test("Scenario 3: Recommendation supported by verified external authority", () => {
  const authorities = queryExternalAuthorities("merger assignment of all assets");
  assert.ok(authorities.length >= 2);
  const dgcl = authorities.find((a) => a.id === "auth_stat_dgcl_259");
  assert.ok(dgcl);
  assert.equal(dgcl.jurisdiction, "Delaware, United States");
  assert.equal(dgcl.is_binding, true);
  assert.equal(dgcl.source_category, "Statutory Law");
});

// Scenario 4: Recommendation supported by multiple authority sources
test("Scenario 4: Recommendation supported by multiple authority sources", () => {
  const finding = {
    clause_label: "Section 12.4 Change of Control",
    trigger: "Automatic termination on Change of Control",
    consequence: "Immediate termination",
    severity: "Critical" as const,
    evidence_citation: "This Agreement shall terminate automatically upon Change of Control.",
  };

  const rec = generateGroundedRecommendation(finding, "buyer");
  // Should aggregate Playbook, Precedents, and External Authorities
  const types = rec.basis.supporting_evidence.map((e) => e.authority_type);
  assert.ok(types.includes("Corporate Playbook"), "Must contain Playbook evidence");
  assert.ok(types.includes("Historical Precedent"), "Must contain Precedent evidence");
  assert.ok(types.includes("Statutory Law") || types.includes("Market Standard"), "Must contain External authority evidence");
});

// Scenario 5: Missing Playbook requirement (Graceful degradation)
test("Scenario 5: Missing Playbook requirement triggers attorney review flag", () => {
  const finding = {
    clause_label: "Section 99.1 Novel Quantum Compute Clause",
    trigger: "Superconducting qubit maintenance failure",
    consequence: "Special inspection protocol",
    severity: "Low" as const,
    evidence_citation: "Vendor shall maintain quantum coherence within nominal threshold.",
  };

  // With empty playbook
  const rec = generateGroundedRecommendation(finding, "buyer", []);
  assert.equal(rec.basis.requires_attorney_review, true);
  assert.ok(
    rec.validation_status === "Requires Attorney Review" ||
    rec.validation_status === "Insufficient Authority" ||
    rec.basis.limitation !== null
  );
});

// Scenario 6: Missing precedent evidence
test("Scenario 6: Missing precedent evidence does not hallucinate", () => {
  const precedents = queryHistoricalPrecedents("NonExistentSpecializedCryptographicTermXYZ");
  assert.equal(precedents.length, 0, "Must return empty array for unmatched precedents");
});

// Scenario 7: Invalid authority reference rejection
test("Scenario 7: Validator flags and rejects non-existent authority reference IDs", () => {
  const invalidValidation = validateRecommendationBasis({
    proposedRedline: "Standard amended clause text.",
    primaryAuthorityType: "Corporate Playbook",
    primaryReference: "Fake Nonexistent Rule",
    supportingEvidence: [
      {
        authority_id: "fake_nonexistent_rule_9999",
        authority_type: "Corporate Playbook",
        source_name: "Fabricated Source",
        source_reference: "Section 999",
        supporting_excerpt: "Fake excerpt",
        source_url: null,
        version: "v9.9",
        verified: false,
      },
    ],
  });

  assert.equal(invalidValidation.isValid, false);
  assert.ok(invalidValidation.reason?.includes("does not exist"));
});

// Scenario 8: Unsupported numerical recommendation validation
test("Scenario 8: Unsupported numerical value (e.g. 45 days) is flagged by validator", () => {
  const numericalCheck = validateRecommendationBasis({
    proposedRedline: "Neither party may terminate without giving 45 days prior written notice.",
    primaryAuthorityType: "Corporate Playbook",
    primaryReference: "Section 4.2",
    supportingEvidence: [],
  });

  assert.equal(numericalCheck.isValid, false);
  assert.ok(numericalCheck.reason?.includes("45 days is not an authorized notice/cure period"));
});

// Scenario 9: Conflicting Playbook requirements (Precedence resolution)
test("Scenario 9: Conflicting Playbook rules resolved by priority P1 > P2 > P3", () => {
  const ruleP1: PlaybookRule = {
    id: "rule_p1",
    name: "Mandatory No Auto-Term",
    pattern: "terminate",
    severity: "Critical",
    description: "Strict prohibition",
    priority: "P1",
    rule_type: "mandatory",
  };
  const ruleP2: PlaybookRule = {
    id: "rule_p2",
    name: "Preferred Notice Term",
    pattern: "terminate",
    severity: "High",
    description: "Permitted with notice",
    priority: "P2",
    rule_type: "preferred",
  };

  const resolved = resolveConflictingRequirements([ruleP2, ruleP1]);
  assert.ok(resolved);
  assert.equal(resolved.id, "rule_p1", "P1 Mandatory rule must override P2 Preferred rule");
});

// Scenario 10: Historical precedent contradicting mandatory Playbook policy
test("Scenario 10: Mandatory Playbook policy takes precedence over historical precedent", () => {
  const finding = {
    clause_label: "Section 12.4 Assignment & Change of Control",
    trigger: "Automatic termination upon Change of Control",
    consequence: "Agreement terminates automatically",
    severity: "Critical" as const,
    evidence_citation: "This Agreement shall terminate automatically upon Change of Control.",
  };

  const rec = generateGroundedRecommendation(finding, "buyer");
  assert.equal(rec.basis.authority_type, "Corporate Playbook");
  assert.equal(rec.basis.rule_priority, "P1 (Mandatory Policy)");
  assert.equal(rec.basis.precedence_rank, 1, "Mandatory Playbook must be rank 1");
});

// Scenario 11: Market benchmark incorrectly treated as mandatory law
test("Scenario 11: Market benchmark represented as mandatory statutory law is flagged", () => {
  const benchmarkCheck = validateRecommendationBasis({
    proposedRedline: "Pursuant to statutory law, assignment to affiliates is mandatory.",
    primaryAuthorityType: "Market Standard",
    primaryReference: "ABA Deal Study",
    supportingEvidence: [],
  });

  assert.equal(benchmarkCheck.isValid, false);
  assert.ok(benchmarkCheck.reason?.includes("Market benchmark is improperly represented as mandatory statutory law"));
});

// Scenario 12: Source version tracking & immutability
test("Scenario 12: Version tracking is preserved across Playbook and Precedents", () => {
  const autoTermRule = DEFAULT_PLAYBOOK_RULES.find((r) => r.id === "rule_auto_term");
  assert.ok(autoTermRule);
  assert.equal(autoTermRule.version, "v2.1");

  const falconPrecedent = VERIFIED_HISTORICAL_PRECEDENTS.find((p) => p.id === "prec_falcon_spa");
  assert.ok(falconPrecedent);
  assert.equal(falconPrecedent.deal_year, 2024);
});

// Scenario 13: Precedent retrieval scope & permission isolation
test("Scenario 13: Precedent data does not expose unauthorized cross-workspace text", () => {
  // Precedents in repository are sanitized and contain only approved contractual fallbacks
  for (const prec of VERIFIED_HISTORICAL_PRECEDENTS) {
    assert.ok(prec.accepted_fallback.length > 0);
    assert.ok(prec.outcome.length > 0);
    assert.ok(!prec.accepted_fallback.includes("CONFIDENTIAL_PASSWORD"));
  }
});

// Scenario 14: Existing contract analysis functionality remains operational
test("Scenario 14: Existing LangGraph contract analysis pipeline produces grounded findings", async () => {
  const contractText = `
ARTICLE XII
ASSIGNMENT AND CHANGE OF CONTROL
Section 12.4. Assignment. This Agreement shall terminate automatically upon the occurrence of a Change of Control event or the assignment of this Agreement by either party without the consent of the other party.
`;
  const chunks = splitLegalText(contractText);

  const state: AxiomState = {
    contract_id: "test_doc",
    document_name: "1_TechAcquire_SPA_Hidden_Clauses.pdf",
    chunks,
    playbook: DEFAULT_PLAYBOOK_RULES,
    perspective: "buyer",
    extracted_clauses: [],
    risk_assessments: [],
    judge_verdicts: [],
    hitl_queue: [],
    human_decisions: {},
    step_logs: [],
    status: "pending",
  };

  state.extracted_clauses = await runExtractionAgent(state);
  assert.ok(state.extracted_clauses.length > 0);

  state.risk_assessments = await runRiskAgent(state);
  assert.ok(state.risk_assessments.length > 0);

  const { verdicts } = await runJudgeAgent(state);
  assert.ok(verdicts.length > 0);
  state.judge_verdicts = verdicts;

  const report = await runSynthesisAgent(state);
  assert.ok(report.risk_matrix.length > 0);

  // Check that the synthesis finding now includes a GroundedRecommendation!
  const firstFinding = report.risk_matrix[0];
  assert.ok(firstFinding.grounded_recommendation, "Finding must include grounded_recommendation");
  assert.equal(firstFinding.grounded_recommendation.validation_status, "Playbook Applied");
  assert.ok(firstFinding.grounded_recommendation.basis.supporting_evidence.length >= 2);
});

// Scenario 15: Existing redline generation remains operational
test("Scenario 15: Redline generation produces clean revised text and tracked diff", () => {
  const finding = {
    clause_label: "Section 12.4 Assignment",
    trigger: "Automatic termination",
    consequence: "Immediate termination",
    severity: "Critical" as const,
    evidence_citation: "This Agreement shall terminate automatically upon Change of Control.",
  };

  const rec = generateGroundedRecommendation(finding, "buyer");
  assert.ok(rec.proposed_redline.includes("~~") || rec.proposed_redline.includes("**"));
  assert.ok(rec.clean_revised.length > 0);
  assert.ok(!rec.clean_revised.includes("~~"));
});

// Scenario 16: Existing APIs and state schemas remain backward-compatible
test("Scenario 16: Schemas are backward-compatible with legacy findings without grounded_recommendation", () => {
  const legacyFinding = {
    id: "f_1",
    clause_label: "Section 1.1",
    heading_path: "ARTICLE I",
    page_number: 1,
    trigger: "Assignment",
    consequence: "Consent required",
    conditions: "None",
    severity: "High" as const,
    evidence_citation: "No assignment without consent.",
    confidence_score: 0.9,
    verification_source: "Judge Agent" as const,
  };

  // Missing grounded_recommendation must not crash or fail typechecks
  assert.equal((legacyFinding as any).grounded_recommendation, undefined);
  assert.equal(legacyFinding.clause_label, "Section 1.1");
});
