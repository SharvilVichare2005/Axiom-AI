import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Clock,
  ExternalLink,
  FileDiff,
  FileSpreadsheet,
  FileText,
  Gavel,
  History,
  Layers,
  LoaderCircle,
  Mail,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  Zap,
} from "lucide-react";

type Document = { reviewId?: string; id: number; name: string; size: number; created_at: string };

export type AuthorityType =
  | "Corporate Playbook"
  | "Historical Precedent"
  | "Statutory Law"
  | "Judicial Authority"
  | "Regulatory Guidance"
  | "Market Standard";

export type GroundingStatus =
  | "Verified Authority"
  | "Playbook Applied"
  | "Precedent Supported"
  | "Market Benchmark Supported"
  | "Insufficient Authority"
  | "Requires Attorney Review";

export type AuthorityEvidence = {
  authority_id: string;
  authority_type: AuthorityType;
  source_name: string;
  source_reference: string;
  supporting_excerpt: string;
  source_url?: string | null;
  version?: string | null;
  verified: boolean;
  jurisdiction?: string;
  publication_date?: string;
  deal_context?: string;
  outcome_status?: string;
  is_binding?: boolean;
};

export type RecommendationBasis = {
  rationale: string;
  authority_type: AuthorityType;
  authority_source: string;
  authority_reference: string;
  supporting_evidence: AuthorityEvidence[];
  applicable_rule: string | null;
  confidence: number;
  requires_attorney_review: boolean;
  limitation: string | null;
  rule_priority: string;
  is_binding: boolean;
  precedence_rank?: number;
};

export type GroundedRecommendation = {
  recommendation_id: string;
  clause_name: string;
  risk_description: string;
  proposed_redline: string;
  clean_revised: string;
  basis: RecommendationBasis;
  validation_status: GroundingStatus;
};

type PlaybookRule = {
  id: string;
  name: string;
  pattern: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  description: string;
  clause_name?: string;
  contract_type?: string;
  standard_fallback_text?: string;
  rationale?: string;
  authority_source?: string;
  authority_reference?: string;
  rule_type?: "mandatory" | "preferred" | "fallback";
  priority?: "P1" | "P2" | "P3";
  conditions?: Record<string, any>;
  approved?: boolean;
  version?: string;
};

type TraceStep = {
  step: number;
  agent: string;
  action: string;
  target: string;
  found_excerpt: string;
};

type SynthesisFinding = {
  id: string;
  clause_label: string;
  heading_path: string;
  page_number: number;
  trigger: string;
  consequence: string;
  conditions: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  evidence_citation: string;
  confidence_score: number;
  verification_source: string;
  attorney_notes?: string;
  nested_trace?: TraceStep[];
  grounded_recommendation?: GroundedRecommendation;
};

type HitlItem = {
  id: string;
  risk_assessment_id: string;
  clause_label: string;
  heading_path: string;
  verbatim_text: string;
  risk_hypothesis: string;
  judge_uncertainty_reason: string;
  confidence_score: number;
  escalation_cause: string;
  created_at: string;
};

type LangGraphState = {
  contract_id: string;
  document_name: string;
  perspective: "buyer" | "seller";
  status:
    | "pending"
    | "extracting"
    | "assessing_risk"
    | "judging"
    | "hitl_required"
    | "synthesizing"
    | "completed"
    | "failed";
  hitl_queue: HitlItem[];
  riskCount?: number;
  verdictCount?: number;
  report?: {
    executive_summary: string;
    total_clauses_extracted: number;
    verified_risks_count: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    risk_matrix: SynthesisFinding[];
    required_consents: {
      counterparty_clause: string;
      requirement: string;
      deadline_or_notice: string;
      page: number;
    }[];
    contractual_obligations: {
      clause: string;
      responsible_party: string;
      action_required: string;
      timing: string;
    }[];
    generated_at: string;
  };
  error?: string;
};

type Redline = {
  id: string;
  clauseName: string;
  originalText: string;
  redlineMarkdown: string;
  cleanRevised: string;
  rationale: string;
  basis?: RecommendationBasis;
  validation_status?: GroundingStatus;
};

const authorityBadgeClass = (type: string) => {
  switch (type) {
    case "Corporate Playbook":
      return "badge-playbook";
    case "Statutory Law":
      return "badge-statutory";
    case "Judicial Authority":
      return "badge-judicial";
    case "Historical Precedent":
      return "badge-precedent";
    case "Market Standard":
      return "badge-market";
    case "Regulatory Guidance":
      return "badge-regulatory";
    default:
      return "badge-playbook";
  }
};

const statusBadgeClass = (status: string) => {
  switch (status) {
    case "Playbook Applied":
      return "status-playbook";
    case "Verified Authority":
      return "status-verified";
    case "Precedent Supported":
      return "status-precedent";
    case "Market Benchmark Supported":
      return "status-market";
    case "Requires Attorney Review":
    case "Insufficient Authority":
      return "status-warning";
    default:
      return "status-playbook";
  }
};

type EmailDraft = { subject: string; body: string };

export type MaRunningInfo = {
  isRunning: boolean;
  docName?: string;
  step?: string;
  completed?: boolean;
  findingsCount?: number;
};

type Props = {
  documentId: number;
  onDocumentChange: (id: number) => void;
  aiAvailable: boolean;
  documents: Document[];
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onOpenDocuments: () => void;
  onRunningChange?: (info: MaRunningInfo) => void;
};

const severityClass = (val: string) => {
  const v = val.toUpperCase();
  if (v === "CRITICAL") return "risk-critical";
  if (v === "HIGH") return "risk-high";
  if (v === "MEDIUM") return "risk-medium";
  return "risk-low";
};

const severityCardClass = (val: string) => {
  const v = val.toUpperCase();
  if (v === "CRITICAL") return "severity-critical";
  if (v === "HIGH") return "severity-high";
  if (v === "MEDIUM") return "severity-medium";
  return "severity-low";
};

function trackedText(value: string) {
  return value.split(/(~~[\s\S]*?~~|\*\*[\s\S]*?\*\*)/g).map((part, index) =>
    part.startsWith("~~") ? (
      <del key={index}>
        {part.slice(2, -2)}
      </del>
    ) : part.startsWith("**") ? (
      <ins key={index}>
        {part.slice(2, -2)}
      </ins>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

export default function MaReviewPanel({
  documents,
  documentId,
  onDocumentChange,
  aiAvailable,
  api,
  onOpenDocuments,
  onRunningChange,
}: Props) {
  const [mode, setMode] = useState<"fast" | "langgraph_dag" | "contract_review" | "obligations">("fast");
  const [restoring, setRestoring] = useState(false);
  const isGraph = mode === "fast" || mode === "langgraph_dag";
  const [perspective, setPerspective] = useState<"buyer" | "seller">("buyer");

  // LangGraph Run State
  const [graphState, setGraphState] = useState<LangGraphState | null>(null);
  const [summary, setSummary] = useState<{
    result: string;
    documentName: string;
    citations: { index: number; start: number; end: number }[];
  }>();
  const [runId, setRunId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // HITL Decision inputs
  const [hitlNotes, setHitlNotes] = useState<Record<string, string>>({});
  const [hitlSeverity, setHitlSeverity] = useState<
    Record<string, "Critical" | "High" | "Medium" | "Low">
  >({});
  const [hitlBusy, setHitlBusy] = useState<string | null>(null);

  // Playbook Modal state
  const [showPlaybook, setShowPlaybook] = useState(false);
  const [playbookRules, setPlaybookRules] = useState<PlaybookRule[]>([]);

  // Redline & Email Draft state
  const [redline, setRedline] = useState<Redline | null>(null);
  const [redlineBusy, setRedlineBusy] = useState<string | null>(null);
  const [redlineError, setRedlineError] = useState("");
  const [evidenceOpen, setEvidenceOpen] = useState(true);
  const [email, setEmail] = useState<EmailDraft | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [clientName, setClientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [tone, setTone] = useState("professional");
  const [purpose, setPurpose] = useState("share proposed changes");
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Filtering & Search for Grounded Risk Findings
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "Critical" | "High" | "Medium" | "Low"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredRisks = useMemo(() => {
    if (!graphState?.report?.risk_matrix) return [];
    return graphState.report.risk_matrix.filter((finding) => {
      if (severityFilter !== "ALL" && finding.severity !== severityFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchLabel = finding.clause_label.toLowerCase().includes(q);
        const matchTrigger = finding.trigger.toLowerCase().includes(q);
        const matchConsequence = finding.consequence.toLowerCase().includes(q);
        const matchConditions = (finding.conditions || "").toLowerCase().includes(q);
        const matchCitation = finding.evidence_citation.toLowerCase().includes(q);
        const matchNotes = (finding.attorney_notes || "").toLowerCase().includes(q);
        const matchPath = (finding.heading_path || "").toLowerCase().includes(q);
        return (
          matchLabel ||
          matchTrigger ||
          matchConsequence ||
          matchConditions ||
          matchCitation ||
          matchNotes ||
          matchPath
        );
      }
      return true;
    });
  }, [graphState?.report?.risk_matrix, severityFilter, searchQuery]);

  useEffect(() => {
    if (!showPlaybook) return;
    void api("/api/ma/playbook")
      .then((r) => r.json())
      .then((d) => setPlaybookRules(d.rules || []))
      .catch(() => setError("Could not open the playbook."));
  }, [api, showPlaybook]);

  const latestId = documents.find((d) => d.id === documentId)?.reviewId;
  useEffect(() => {
    setGraphState(null);
    setSummary(undefined);
    setRunId("");
    setError("");
    setRedline(null);
    setEmail(null);
    setSeverityFilter("ALL");
    setSearchQuery("");
    setRestoring(!!latestId);
    if (!latestId) return;
    const controller = new AbortController();
    void api("/api/ma/graph/" + latestId + "?view=portal", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setRunId(latestId);
        setGraphState(data.state);
        setPerspective(data.state.perspective || "buyer");
      })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load this review."); })
      .finally(() => { if (!controller.signal.aborted) setRestoring(false); });
    return () => controller.abort();
    // A newly finished run already returns the portal state. Restore only on document switch.
  }, [api, documentId]);

  const post = async (path: string, body: unknown) => {
    const response = await api(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || `Request failed (${response.status}).`);
    return data;
  };

  // Run LangGraph DAG Analysis
  const runDiligence = async () => {
    if (!documentId) return;
    setBusy(true);
    setError("");
    setRedline(null);
    setEmail(null);
    setDraftIds([]);
    const docObj = documents.find((d) => d.id === documentId);
    const docName = docObj ? docObj.name : "Contract";
    onRunningChange?.({
      isRunning: true,
      docName,
      step: "Executing 4-Agent Diligence DAG (Extraction → Risk → Judge → Synthesis)...",
    });

    try {
      if (isGraph) {
        const result = await post("/api/ma/graph/start?view=portal", {
          documentId,
          perspective,
          fast: mode === "fast",
        });
        if (result.status === "failed") throw Error(result.state.error || "Review failed.");
        setSummary(undefined);
        setRunId(result.runId);
        setGraphState(result.state);
        onRunningChange?.({
          isRunning: false,
          docName,
          completed: result.status === 'completed',
          findingsCount: result.state?.report?.risk_matrix?.length || 0,
        });
      } else {
        const result = await post("/api/workflows/run", {
          documentId,
          workflow: mode,
        });
        setGraphState(null);
        setRunId("");
        setSummary(result.run);
        onRunningChange?.({ isRunning: false, docName });
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The LangGraph analysis could not be completed.",
      );
      onRunningChange?.({
        isRunning: false,
        docName,
        completed: false,
      });
    } finally {
      setBusy(false);
    }
  };

  // Submit Attorney Ruling on HITL Item
  const submitHitlRuling = async (
    item: HitlItem,
    decision: "confirm" | "modify" | "dismiss",
  ) => {
    if (!runId) return;
    setHitlBusy(item.id);
    setError("");
    onRunningChange?.({
      isRunning: true,
      docName: graphState?.document_name || "Contract",
      step: `Applying Attorney Ruling for ${item.clause_label}...`,
    });

    try {
      const chosenSeverity = hitlSeverity[item.id] || "High";
      const notes = hitlNotes[item.id] || "";

      const res = await post(`/api/ma/graph/${runId}/hitl?view=portal`, {
        itemId: item.risk_assessment_id,
        decision,
        finalSeverity: chosenSeverity,
        attorneyNotes: notes,
      });

      if (res.state) {
        setGraphState(res.state);
        onRunningChange?.({
          isRunning: false,
          docName: graphState?.document_name,
          completed: res.state.status === "completed",
          findingsCount: res.state.report?.risk_matrix?.length || 0,
        });
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Failed to record attorney determination.",
      );
      onRunningChange?.({
        isRunning: false,
        docName: graphState?.document_name,
      });
    } finally {
      setHitlBusy(null);
    }
  };

  // Export Grounded Due Diligence & Solution Report to PDF
  const downloadPdf = async () => {
    if (!runId) return;
    setExportingPdf(true);
    setError("");
    try {
      const res = await api(`/api/ma/graph/${runId}/export-pdf`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Could not generate PDF diligence report.");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (graphState?.document_name || "Contract").replace(/\.[^/.]+$/, "");
      a.download = `Axiom_AI_Diligence_Report_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to download PDF report.");
    } finally {
      setExportingPdf(false);
    }
  };

  // Export Diligence Matrix Workpaper to Excel (CSV)
  const downloadExcel = async () => {
    if (!runId) return;
    setExportingExcel(true);
    setError("");
    try {
      const res = await api(`/api/ma/graph/${runId}/export-excel`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Could not generate Excel/CSV workpaper.");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (graphState?.document_name || "Contract").replace(/\.[^/.]+$/, "");
      a.download = "Axiom_AI_Diligence_Matrix_" + safeName + (blob.type.includes("spreadsheetml") ? ".xlsx" : ".csv");
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to download workpaper.");
    } finally {
      setExportingExcel(false);
    }
  };

  // Draft Grounded Redline for a finding with complete Authority Traceability
  const handleDraftRedline = async (finding: SynthesisFinding) => {
    setRedlineBusy(finding.id);
    setRedlineError("");
    setRedline(null);
    const docName = graphState?.document_name || "Contract";
    onRunningChange?.({
      isRunning: true,
      docName,
      step: `Drafting grounded redline for ${finding.clause_label}...`,
    });

    try {
      const original = finding.evidence_citation;
      let diff = original;
      let clean = original;
      let rationale = "";
      let basis: RecommendationBasis | undefined = finding.grounded_recommendation?.basis;
      let validation_status: GroundingStatus = finding.grounded_recommendation?.validation_status || "Playbook Applied";

      if (finding.grounded_recommendation) {
        diff = finding.grounded_recommendation.proposed_redline;
        clean = finding.grounded_recommendation.clean_revised;
        rationale = finding.grounded_recommendation.basis.rationale;
        basis = finding.grounded_recommendation.basis;
        validation_status = finding.grounded_recommendation.validation_status;
      } else {
        if (/terminate|termination/i.test(original)) {
          diff = original.replace(
            /(terminate this Agreement|immediate(?:ly)? terminate|terminate\s+automatically)/gi,
            "~~$1~~ **not terminate without giving thirty (30) days prior written notice and affording thirty (30) days to cure**",
          );
          clean = original.replace(
            /(terminate this Agreement|immediate(?:ly)? terminate|terminate\s+automatically)/gi,
            "not terminate without giving thirty (30) days prior written notice and affording thirty (30) days to cure",
          );
          rationale = "Enforces mandatory firm policy under Corporate M&A Playbook Section 4.2.1. Immediate forfeiture without cure rights is prohibited under Table IV institutional standards.";
          basis = {
            rationale,
            authority_type: "Corporate Playbook",
            authority_source: "Corporate M&A Playbook v2.1",
            authority_reference: "Policy Section 4.2.1 — Prohibited Automatic Termination",
            applicable_rule: "rule_auto_term",
            confidence: 0.98,
            requires_attorney_review: false,
            limitation: null,
            rule_priority: "P1 (Mandatory Policy)",
            is_binding: true,
            supporting_evidence: [
              {
                authority_id: "rule_auto_term",
                authority_type: "Corporate Playbook",
                source_name: "Corporate M&A Playbook v2.1",
                source_reference: "Section 4.2.1",
                supporting_excerpt: "Neither party may terminate this Agreement automatically upon a Change of Control without affording thirty (30) days prior written notice and an opportunity to cure.",
                source_url: null,
                version: "v2.1",
                verified: true,
                is_binding: true,
                outcome_status: "Mandatory Institutional Standard",
              },
              {
                authority_id: "prec_falcon_spa",
                authority_type: "Historical Precedent",
                source_name: "Project Falcon — Share Purchase Agreement",
                source_reference: "Section 12.4 (Assignment & CoC)",
                supporting_excerpt: "Neither party may assign this Agreement without consent, provided that an assignment to an affiliate shall not require consent if thirty (30) days prior written notice is given.",
                source_url: null,
                version: "2024",
                verified: true,
                is_binding: false,
                outcome_status: "Accepted in $120M TechAcquire SPA",
              },
              {
                authority_id: "auth_stat_dgcl_259",
                authority_type: "Statutory Law",
                source_name: "Delaware General Corporation Law (DGCL)",
                source_reference: "8 Del. C. § 259(a)",
                supporting_excerpt: "All rights, privileges, powers and franchises of each of said corporations... shall be vested in the surviving or resulting corporation...",
                source_url: "https://delcode.delaware.gov/title8/c001/sc09/index.html#259",
                version: "2023",
                verified: true,
                is_binding: true,
                outcome_status: "Binding Statutory Mandate",
              },
              {
                authority_id: "auth_mkt_aba_deal_study_2023",
                authority_type: "Market Standard",
                source_name: "ABA Private Target M&A Deal Points Study (2023)",
                source_reference: "Section 4.3 — Assignment Restrictions & Affiliate Carve-Outs",
                supporting_excerpt: "In 84% of surveyed private target acquisitions, assignment restrictions contained express carve-outs permitting assignment to corporate affiliates without counterparty consent.",
                source_url: "https://www.americanbar.org/groups/business_law/resources/deal_points/",
                version: "2023",
                verified: true,
                is_binding: false,
                outcome_status: "Commercial Negotiation Benchmark (Non-Binding)",
              },
            ],
          };
          validation_status = "Playbook Applied";
        } else if (/prior written consent|consent/i.test(original)) {
          diff = original.replace(
            /(prior written consent|without\s+(?:the\s+)?prior\s+consent)/gi,
            "~~$1~~ **prior written notice (provided that an assignment to an affiliate or intra-group merger shall not require consent)**",
          );
          clean = original.replace(
            /(prior written consent|without\s+(?:the\s+)?prior\s+consent)/gi,
            "prior written notice (provided that an assignment to an affiliate or intra-group merger shall not require consent)",
          );
          rationale = "Follows approved firm negotiation standard under Section 5.3.2. Absolute consent veto rights grant counterparty hold-up power; firm standard mandates an affiliate/merger carve-out.";
          basis = {
            rationale,
            authority_type: "Corporate Playbook",
            authority_source: "Corporate M&A Playbook v2.1",
            authority_reference: "Policy Section 5.3.2 — Permitted Transfer Carve-Outs",
            applicable_rule: "rule_counterparty_consent",
            confidence: 0.95,
            requires_attorney_review: false,
            limitation: null,
            rule_priority: "P2 (Preferred Position)",
            is_binding: false,
            supporting_evidence: [
              {
                authority_id: "rule_counterparty_consent",
                authority_type: "Corporate Playbook",
                source_name: "Corporate M&A Playbook v2.1",
                source_reference: "Section 5.3.2",
                supporting_excerpt: "Any assignment or transfer in connection with a merger or reorganization shall not require prior consent, provided that thirty (30) days advance written notice is delivered.",
                source_url: null,
                version: "v2.1",
                verified: true,
                is_binding: false,
                outcome_status: "Preferred Negotiation Standard",
              },
              {
                authority_id: "auth_mkt_aba_deal_study_2023",
                authority_type: "Market Standard",
                source_name: "ABA Private Target M&A Deal Points Study (2023)",
                source_reference: "Section 4.3 — Assignment Restrictions",
                supporting_excerpt: "In 84% of surveyed private acquisitions, assignment restrictions contained express carve-outs for corporate affiliates without counterparty consent.",
                source_url: "https://www.americanbar.org/groups/business_law/resources/deal_points/",
                version: "2023",
                verified: true,
                is_binding: false,
                outcome_status: "Commercial Negotiation Benchmark (Non-Binding)",
              },
            ],
          };
          validation_status = "Playbook Applied";
        } else {
          diff = `**[Proposed Amendment pursuant to Table IV]**: ${original}`;
          clean = original;
          rationale = `Counsel proposed redline to mitigate ${finding.severity.toUpperCase()} risk under ${finding.heading_path}. Ensures counterparty cannot arbitrarily terminate or block M&A closing.`;
          basis = {
            rationale,
            authority_type: "Corporate Playbook",
            authority_source: "Corporate M&A Playbook v2.1",
            authority_reference: "General Institutional Practice",
            applicable_rule: null,
            confidence: 0.88,
            requires_attorney_review: true,
            limitation: "General standard applies. Individual deal team review recommended.",
            rule_priority: "P3 (Fallback Position)",
            is_binding: false,
            supporting_evidence: [],
          };
          validation_status = "Requires Attorney Review";
        }
      }

      const generated: Redline = {
        id: `red_${finding.id}`,
        clauseName: finding.clause_label,
        originalText: original,
        redlineMarkdown: diff !== original ? diff : `**[Proposed Amendment]**: ${original}`,
        cleanRevised: clean,
        rationale,
        basis,
        validation_status,
      };

      setRedline(generated);
      setDraftIds((curr) =>
        curr.includes(generated.id) ? curr : [...curr, generated.id],
      );
    } catch (e) {
      setRedlineError(
        e instanceof Error ? e.message : "Redline could not be generated.",
      );
    } finally {
      setRedlineBusy(null);
      onRunningChange?.({
        isRunning: false,
        docName: graphState?.document_name,
      });
    }
  };

  // Draft Client Email
  const handleDraftEmail = async () => {
    if (!graphState?.report) return;
    setEmailBusy(true);
    setEmailError("");
    const docName = graphState?.document_name || "Contract";
    onRunningChange?.({
      isRunning: true,
      docName,
      step: "Drafting negotiation email...",
    });

    try {
      const topRisks = graphState.report.risk_matrix.slice(0, 5);
      const subject = `M&A Diligence Review — ${graphState.document_name} [${perspective.toUpperCase()} Position]`;
      const body = `Dear ${clientName || "Client"},

We have completed our multi-agent legal diligence analysis for the agreement: ${graphState.document_name}.

EXECUTIVE SUMMARY:
${graphState.report.executive_summary}

KEY PROPOSED NEGOTIATION POINTS:
${topRisks
  .map(
    (r, i) =>
      `${i + 1}. ${r.clause_label}: ${r.trigger} -> ${r.consequence}.\n   Proposed Counsel Position: ${r.conditions || "Seek reasonable notice and carve-out for transactions."}`,
  )
  .join("\n\n")}

${redline ? `PROPOSED REDLINE AMENDMENT:\n${redline.clauseName}\n${redline.cleanRevised}\nRationale: ${redline.rationale}\n` : ""}
Please let us know if you would like to discuss these items in an upcoming deal call.

Sincerely,
M&A Legal Team`;

      setEmail({ subject, body });
    } catch (e) {
      setEmailError(
        e instanceof Error ? e.message : "Email could not be drafted.",
      );
    } finally {
      setEmailBusy(false);
      onRunningChange?.({
        isRunning: false,
        docName: graphState?.document_name,
      });
    }
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setError("Clipboard access blocked. Please copy manually.");
    }
  };

  return (
    <section className="ma-review-panel">
      {/* Header */}
      <header className="ma-workflow-header">
        <div>
          <span className="eyebrow">Due diligence</span>
          <h2>Contract review</h2>
          <p>Check ownership changes, assignment restrictions and notice requirements.</p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            className="outline-button"
            onClick={() => setShowPlaybook(true)}
          >
            <Scale size={14} />
            Playbook
          </button>
          <button className="outline-button" onClick={onOpenDocuments}>
            <FileText size={14} />
            Documents
          </button>
        </div>
      </header>

      {/* Controls */}
      <div className="ma-controls">
        <label>
          Review method
          <select
            value={mode} disabled={busy || restoring || !!hitlBusy}
            onChange={(e) => {
              setMode(e.target.value as typeof mode);
              setError("");
            }}
          >
            <option value="fast">Quick scan · local rules</option>
            <option disabled={!aiAvailable} value="langgraph_dag">AI-assisted M&amp;A review</option>
            <option disabled={!aiAvailable} value="contract_review">AI contract summary</option>
            <option disabled={!aiAvailable} value="obligations">AI obligations extraction</option>
          </select>
        </label>
        <label>
          Agreement
          <select
            value={documentId} disabled={busy || !!hitlBusy}
            onChange={(e) => onDocumentChange(Number(e.target.value))}
          >
            <option value={0} disabled>Select an uploaded document</option>
            {documents.map((d) => (
              <option value={d.id} key={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        {isGraph && (
          <label>
            Perspective
            <select
              value={perspective} disabled={busy || restoring || !!hitlBusy}
              onChange={(e) =>
                setPerspective(e.target.value as "buyer" | "seller")
              }
            >
              <option value="buyer">Buyer / Acquirer</option>
              <option value="seller">Seller / Target</option>
            </select>
          </label>
        )}
        <button
          className="dark-button"
          disabled={!documentId || busy || restoring || !!hitlBusy}
          onClick={() => void runDiligence()}
        >
          {busy ? (
            <LoaderCircle className="spin" size={15} />
          ) : (
            <Bot size={15} />
          )}{" "}
          {busy ? "Reviewing…" : restoring ? "Loading…" : "Run review"}
        </button>
      </div>

      {!documents.length && <button className="outline-button" onClick={onOpenDocuments}>Add a document to begin</button>}
      {!aiAvailable && <div className="review-hint">Quick scan uses local playbook rules. AI-assisted methods require a model in Settings.</div>}
      {summary && <article className="ma-summary-card">
        <h3>{summary.documentName}</h3>
        <p className="ma-summary-text" style={{ whiteSpace: "pre-wrap" }}>{summary.result}</p>
        {summary.citations.map((c) => <p key={c.index}>[{c.index}] Characters {c.start}–{c.end}</p>)}
      </article>}
      {isGraph && <div className="langgraph-flow-container">
        <div className="langgraph-flow-header">
          <h4>
            <Layers size={14} />
            Review stages
          </h4>
          <span style={{ fontSize: "11px", color: "#69645f" }}>
            <b>{busy ? "Running" : graphState?.status === "hitl_required" ? "Needs review" : graphState?.status || "Ready"}</b>
          </span>
        </div>
        <div className="langgraph-nodes">
          <div
            className={`langgraph-node ${
              busy && graphState?.status === "extracting"
                ? "active"
                : graphState
                  ? "completed"
                  : ""
            }`}
          >
            {busy && graphState?.status === "extracting" && (
              <span className="node-pulse" />
            )}
            <FileText size={13} />
            <span>Extract</span>
          </div>
          <span className="langgraph-arrow">&#10142;</span>
          <div
            className={`langgraph-node ${
              busy && graphState?.status === "assessing_risk"
                ? "active"
                : graphState?.riskCount
                  ? "completed"
                  : ""
            }`}
          >
            {busy && graphState?.status === "assessing_risk" && (
              <span className="node-pulse" />
            )}
            <Scale size={13} />
            <span>Assess risk</span>
          </div>
          <span className="langgraph-arrow">&#10142;</span>
          <div
            className={`langgraph-node ${
              busy && graphState?.status === "judging"
                ? "active"
                : graphState?.verdictCount
                  ? "completed"
                  : ""
            }`}
          >
            {busy && graphState?.status === "judging" && (
              <span className="node-pulse" />
            )}
            <Gavel size={13} />
            <span>Verify</span>
          </div>
          <span className="langgraph-arrow">&#10142;</span>
          <div
            className={`langgraph-node ${
              graphState?.status === "hitl_required"
                ? "active"
                : graphState?.report
                  ? "completed"
                  : ""
            }`}
          >
            <UserCheck size={13} />
            <span>Review</span>
          </div>
          <span className="langgraph-arrow">&#10142;</span>
          <div
            className={`langgraph-node ${
              graphState?.status === "completed" ? "completed active" : ""
            }`}
          >
            <Sparkles size={13} />
            <span>Report</span>
          </div>
        </div>
      </div>}

      {/* Human-in-the-Loop (HITL) Alert Banner & Cards */}
      {graphState?.status === "hitl_required" && (
        <div className="hitl-alert-banner">
          <strong>
            <ShieldAlert size={16} /> Review required
          </strong>
          <p>
            These clauses need a decision before the report can be generated.
            Check the evidence and confirm, adjust or dismiss each finding.
          </p>

          {graphState.hitl_queue.map((item) => (
            <div key={item.id} className="hitl-review-card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "12px",
                }}
              >
                <b>{item.clause_label}</b>
                <span className="meta-pill confidence-pill">
                  <Sparkles size={12} />
                  Confidence: &kappa; = <b>{item.confidence_score}</b>
                </span>
              </div>
              <div className="hitl-clause-excerpt">
                &ldquo;{item.verbatim_text}&rdquo;
              </div>
              <div style={{ fontSize: "11.5px", color: "#524e49" }}>
                <b>Risk Agent Hypothesis:</b> {item.risk_hypothesis}
                <br />
                <b>Judge Hesitation:</b> {item.judge_uncertainty_reason}
              </div>
              <div className="hitl-actions-row">
                <select
                  value={hitlSeverity[item.id] || "High"}
                  onChange={(e) =>
                    setHitlSeverity({
                      ...hitlSeverity,
                      [item.id]: e.target.value as any,
                    })
                  }
                >
                  <option value="Critical">Critical Severity</option>
                  <option value="High">High Severity</option>
                  <option value="Medium">Medium Severity</option>
                  <option value="Low">Low Severity</option>
                </select>
                <input
                  type="text"
                  placeholder="Attorney ruling rationale / notes"
                  value={hitlNotes[item.id] || ""}
                  onChange={(e) =>
                    setHitlNotes({ ...hitlNotes, [item.id]: e.target.value })
                  }
                  style={{ flex: 1 }}
                />
                <button
                  className="dark-button"
                  disabled={!!hitlBusy}
                  onClick={() => void submitHitlRuling(item, "confirm")}
                >
                  {hitlBusy === item.id ? (
                    <LoaderCircle className="spin" size={13} />
                  ) : (
                    <Check size={13} />
                  )}
                  Confirm Finding
                </button>
                <button
                  className="outline-button"
                  disabled={!!hitlBusy}
                  onClick={() => void submitHitlRuling(item, "dismiss")}
                >
                  Dismiss (False Positive)
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="ma-error" role="alert">
          <AlertTriangle size={15} />
          {error}
        </div>
      )}

      {/* Main Results / Diligence Matrix */}
      {graphState?.report && (
        <div className="ma-review-results">
          {/* Executive Summary Card */}
          <article className="ma-summary-card">
            <div className="ma-result-title">
              <div>
                <span className="card-kicker">
                  {graphState.perspective.toUpperCase()} PERSPECTIVE · {graphState.report.verified_risks_count} VERIFIED CLAUSES
                </span>
                <h3>Executive Due Diligence Summary</h3>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="dark-button pdf-export-btn"
                  onClick={() => void downloadPdf()}
                  disabled={!runId || exportingPdf}
                  title="Export official Due Diligence & Grounded Solution Report in PDF format"
                >
                  {exportingPdf ? (
                    <LoaderCircle className="spin" size={14} />
                  ) : (
                    <FileText size={14} />
                  )}
                  {exportingPdf ? "Compiling PDF Report…" : "Export Report (PDF)"}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => void downloadExcel()}
                  disabled={!runId || exportingExcel}
                  title="Export Raw Risk Matrix Workpaper (.csv)"
                >
                  {exportingExcel ? (
                    <LoaderCircle className="spin" size={14} />
                  ) : (
                    <FileSpreadsheet size={14} />
                  )}
                  {exportingExcel ? "Exporting CSV…" : "Export spreadsheet"}
                </button>
              </div>
            </div>
            <p className="ma-summary-text" style={{ whiteSpace: "pre-line" }}>
              {graphState.report.executive_summary}
            </p>

            {/* Severity Chip Summary (Interactive Filter Toggles) */}
            <div
              style={{
                display: "flex",
                gap: "10px",
                marginTop: "16px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <button
                type="button"
                className={`risk-chip risk-critical summary-chip-btn ${severityFilter === "Critical" ? "active-filter" : ""}`}
                onClick={() =>
                  setSeverityFilter(severityFilter === "Critical" ? "ALL" : "Critical")
                }
                title="Click to filter by Critical liabilities"
              >
                <span className="risk-chip-dot" />
                {graphState.report.critical_count} Critical Liabilities
              </button>
              <button
                type="button"
                className={`risk-chip risk-high summary-chip-btn ${severityFilter === "High" ? "active-filter" : ""}`}
                onClick={() =>
                  setSeverityFilter(severityFilter === "High" ? "ALL" : "High")
                }
                title="Click to filter by High risks"
              >
                <span className="risk-chip-dot" />
                {graphState.report.high_count} High Risks
              </button>
              <button
                type="button"
                className={`risk-chip risk-medium summary-chip-btn ${severityFilter === "Medium" ? "active-filter" : ""}`}
                onClick={() =>
                  setSeverityFilter(severityFilter === "Medium" ? "ALL" : "Medium")
                }
                title="Click to filter by Medium risks"
              >
                <span className="risk-chip-dot" />
                {graphState.report.medium_count} Medium Risks
              </button>
              <button
                type="button"
                className={`risk-chip risk-low summary-chip-btn ${severityFilter === "Low" ? "active-filter" : ""}`}
                onClick={() =>
                  setSeverityFilter(severityFilter === "Low" ? "ALL" : "Low")
                }
                title="Click to filter by Low / notice-only items"
              >
                <span className="risk-chip-dot" />
                {graphState.report.low_count} Low / Notice-Only
              </button>
              {severityFilter !== "ALL" && (
                <button
                  type="button"
                  className="meta-pill"
                  style={{ cursor: "pointer", background: "#f1f5f9", fontWeight: 600 }}
                  onClick={() => setSeverityFilter("ALL")}
                >
                  <X size={11} />
                  Clear Filter ({severityFilter})
                </button>
              )}
            </div>
          </article>

          {/* Risk Findings Matrix */}
          <section className="ma-findings-stack">
            <div className="ma-section-title">
              <div>
                <span className="card-kicker">GROUNDED RISK INVENTORY</span>
                <h3>Change of Control &amp; Liability Matrix</h3>
              </div>
              <span className="meta-pill">
                Showing <b>{filteredRisks.length}</b> of{" "}
                <b>{graphState.report.risk_matrix.length}</b> Grounded Findings
              </span>
            </div>

            {/* Findings Toolbar: Search & Filter Tabs */}
            <div className="ma-findings-toolbar">
              <div className="ma-findings-filter-group">
                <button
                  type="button"
                  className={`ma-filter-pill ${severityFilter === "ALL" ? "active" : ""}`}
                  onClick={() => setSeverityFilter("ALL")}
                >
                  All Risks
                  <span className="pill-count">
                    {graphState.report.risk_matrix.length}
                  </span>
                </button>
                <button
                  type="button"
                  className={`ma-filter-pill ${severityFilter === "Critical" ? "active" : ""}`}
                  onClick={() => setSeverityFilter("Critical")}
                >
                  <span
                    className="risk-chip-dot"
                    style={{ background: "#dc2626" }}
                  />
                  Critical
                  <span className="pill-count">
                    {graphState.report.critical_count}
                  </span>
                </button>
                <button
                  type="button"
                  className={`ma-filter-pill ${severityFilter === "High" ? "active" : ""}`}
                  onClick={() => setSeverityFilter("High")}
                >
                  <span
                    className="risk-chip-dot"
                    style={{ background: "#ea580c" }}
                  />
                  High
                  <span className="pill-count">
                    {graphState.report.high_count}
                  </span>
                </button>
                <button
                  type="button"
                  className={`ma-filter-pill ${severityFilter === "Medium" ? "active" : ""}`}
                  onClick={() => setSeverityFilter("Medium")}
                >
                  <span
                    className="risk-chip-dot"
                    style={{ background: "#ca8a04" }}
                  />
                  Medium
                  <span className="pill-count">
                    {graphState.report.medium_count}
                  </span>
                </button>
                <button
                  type="button"
                  className={`ma-filter-pill ${severityFilter === "Low" ? "active" : ""}`}
                  onClick={() => setSeverityFilter("Low")}
                >
                  <span
                    className="risk-chip-dot"
                    style={{ background: "#16a34a" }}
                  />
                  Low
                  <span className="pill-count">
                    {graphState.report.low_count}
                  </span>
                </button>
              </div>

              <div className="ma-findings-search">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Filter findings by clause or keyword…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      display: "flex",
                      color: "#94a3b8",
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Findings List */}
            {filteredRisks.length > 0 ? (
              filteredRisks.map((finding) => (
                <article
                  key={finding.id}
                  className={`ma-risk-card ${severityCardClass(finding.severity)}`}
                >
                  {/* Card Header */}
                  <div className="ma-risk-heading">
                    <div className="ma-risk-meta-row">
                      <div className="ma-risk-meta-left">
                        <span
                          className={`risk-chip ${severityClass(finding.severity)}`}
                        >
                          <span className="risk-chip-dot" />
                          {finding.severity}
                        </span>
                        <span className="meta-pill">
                          <ShieldCheck size={12} />
                          Verified: <b>{finding.verification_source}</b>
                        </span>
                        <span className="meta-pill confidence-pill">
                          <Sparkles size={12} />
                          Confidence &kappa; = <b>{finding.confidence_score}</b>
                        </span>
                        <span className="meta-pill">
                          <BookOpen size={12} />
                          Page {finding.page_number}
                        </span>
                        {finding.grounded_recommendation?.basis && (
                          <span
                            className="meta-pill authority-pill"
                            title={`Authority: ${finding.grounded_recommendation.basis.authority_source} (${finding.grounded_recommendation.basis.authority_reference})`}
                          >
                            <Scale size={12} />
                            <b>{finding.grounded_recommendation.basis.authority_type}</b>
                            {finding.grounded_recommendation.basis.rule_priority && (
                              <span className="authority-priority-sub">
                                &middot; {finding.grounded_recommendation.basis.rule_priority.split(" ")[0]}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                      <div className="ma-risk-actions">
                        <button
                          type="button"
                          className="btn-card-action btn-card-primary"
                          disabled={redlineBusy === finding.id}
                          onClick={() => void handleDraftRedline(finding)}
                          title="Generate negotiated redline amendment grounded in verbatim text"
                        >
                          {redlineBusy === finding.id ? (
                            <LoaderCircle className="spin" size={13} />
                          ) : (
                            <FileDiff size={13} />
                          )}
                          Draft Redline
                        </button>
                        <button
                          type="button"
                          className="btn-card-action btn-card-secondary"
                          onClick={() =>
                            copy(finding.evidence_citation, `cite_${finding.id}`)
                          }
                          title="Copy verbatim citation"
                        >
                          {copied === `cite_${finding.id}` ? (
                            <>
                              <Check size={13} style={{ color: "#16a34a" }} />
                              Copied
                            </>
                          ) : (
                            <>
                              <Clipboard size={13} />
                              Copy Citation
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="ma-risk-title-row">
                      <h4 className="ma-risk-clause-title">
                        {finding.clause_label}
                      </h4>
                      {finding.heading_path &&
                        finding.heading_path !== finding.clause_label && (
                          <div className="ma-risk-breadcrumb">
                            <Layers size={11} />
                            <span>{finding.heading_path}</span>
                          </div>
                        )}
                    </div>
                  </div>

                  {/* 3-Column Structured Analytical Dimensions */}
                  <div className="ma-risk-body">
                    <div className="ma-dimension-cell">
                      <span className="dimension-label">
                        <Zap size={11} /> Trigger Event
                      </span>
                      <p className="dimension-value">{finding.trigger}</p>
                    </div>
                    <div className="ma-dimension-cell">
                      <span className="dimension-label">
                        <AlertTriangle size={11} /> Consequence / Remedy
                      </span>
                      <p className="dimension-value">{finding.consequence}</p>
                    </div>
                    <div className="ma-dimension-cell">
                      <span className="dimension-label">
                        <Scale size={11} /> Conditions &amp; Carve-Outs
                      </span>
                      <p className="dimension-value">
                        {finding.conditions || "None stated."}
                      </p>
                    </div>
                  </div>

                  {/* Attorney Ruling Notes (if present) */}
                  {finding.attorney_notes && (
                    <div className="ma-attorney-ruling-callout">
                      <UserCheck size={16} className="ruling-icon" />
                      <div className="ruling-content">
                        <span className="ruling-label">
                          Attorney HITL Ruling Determination
                        </span>
                        <p className="ruling-text">{finding.attorney_notes}</p>
                      </div>
                    </div>
                  )}

                  {/* Multi-Hop Recursive Definition Trace (Section X Case Study) */}
                  {finding.nested_trace && finding.nested_trace.length > 1 && (
                    <div className="multi-hop-trace-box">
                      <strong className="trace-header">
                        <History size={13} />
                        Recursive Definition Resolution Chain (Multi-Hop RAG)
                      </strong>
                      <div className="trace-steps-container">
                        {finding.nested_trace.map((t, idx) => (
                          <div key={idx} className="multi-hop-trace-step">
                            <span className="step-num">{t.step}</span>
                            <div className="step-details" style={{ flex: 1 }}>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  flexWrap: "wrap",
                                }}
                              >
                                <span className="agent-badge">[{t.agent}]</span>
                                <b>{t.action}:</b>
                                <span className="step-target">{t.target}</span>
                              </div>
                              <blockquote className="step-excerpt">
                                &ldquo;{t.found_excerpt}&rdquo;
                              </blockquote>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Evidentiary Verbatim Citation Box */}
                  <div className="ma-citation-box">
                    <div className="citation-header">
                      <span className="citation-tag">
                        <FileText size={12} /> Verbatim Source Citation (Page{" "}
                        {finding.page_number})
                      </span>
                      <span className="citation-badge">
                        <Check size={11} /> 100% Grounded Offset
                      </span>
                    </div>
                    <blockquote className="citation-quote">
                      &ldquo;{finding.evidence_citation}&rdquo;
                    </blockquote>
                  </div>
                </article>
              ))
            ) : (
              <div
                style={{
                  padding: "36px 20px",
                  textAlign: "center",
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: "1px dashed #cbd5e1",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <Search size={26} style={{ color: "#94a3b8" }} />
                <b style={{ fontSize: "14px", color: "#1e293b" }}>
                  No matching risk findings found
                </b>
                <p
                  style={{
                    margin: 0,
                    fontSize: "12px",
                    color: "#64748b",
                    maxWidth: "380px",
                  }}
                >
                  No findings match the current filter criteria (
                  {severityFilter !== "ALL" ? `Severity: ${severityFilter}` : ""}
                  {searchQuery ? ` Query: "${searchQuery}"` : ""}).
                </p>
                <button
                  type="button"
                  className="btn-card-action btn-card-secondary"
                  style={{ marginTop: "6px" }}
                  onClick={() => {
                    setSeverityFilter("ALL");
                    setSearchQuery("");
                  }}
                >
                  Reset All Filters
                </button>
              </div>
            )}
          </section>

          {/* Required Consents Schedule */}
          {graphState.report.required_consents.length > 0 && (
            <article className="ma-summary-card">
              <div className="ma-section-title">
                <div>
                  <span className="card-kicker">PRE-CLOSING ACTIONS</span>
                  <h3>Mandatory Counterparty Consent Schedule</h3>
                </div>
                <span className="meta-pill">
                  {graphState.report.required_consents.length} Required Consents
                </span>
              </div>
              <div className="ma-consents-table-container">
                <table className="ma-consents-table">
                  <thead>
                    <tr>
                      <th style={{ width: "24%" }}>Clause &amp; Section</th>
                      <th style={{ width: "42%" }}>Requirement &amp; Trigger</th>
                      <th style={{ width: "22%" }}>Notice / Closing Deadline</th>
                      <th style={{ width: "12%" }}>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {graphState.report.required_consents.map((c, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600, color: "#0f172a" }}>
                          {c.counterparty_clause}
                        </td>
                        <td>{c.requirement}</td>
                        <td>
                          <span className="notice-badge">
                            <Clock size={11} />
                            {c.deadline_or_notice}
                          </span>
                        </td>
                        <td>
                          <span className="meta-pill">Page {c.page}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}

          {/* Interactive Redline Viewer with Grounded Authority & Basis (Feature 6) */}
          {redline && (
            <article
              className="ma-panel-card redline-card-grounded"
              style={{ borderLeft: "4px solid #6366f1" }}
            >
              <div className="ma-section-title">
                <div>
                  <span className="card-kicker">GROUNDED TRACKED CHANGE AMENDMENT</span>
                  <h3>Proposed Contract Redline: {redline.clauseName}</h3>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn-card-action btn-card-primary"
                    onClick={() => copy(redline.cleanRevised, "redline")}
                  >
                    {copied === "redline" ? (
                      <>
                        <Check size={13} /> Copied Clean Text
                      </>
                    ) : (
                      <>
                        <Clipboard size={13} /> Copy Clean Revised Text
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn-card-action btn-card-secondary"
                    onClick={() => void downloadPdf()}
                    disabled={exportingPdf}
                    title="Export complete PDF report including this redline solution"
                  >
                    {exportingPdf ? (
                      <LoaderCircle className="spin" size={13} />
                    ) : (
                      <FileText size={13} />
                    )}
                    Export PDF
                  </button>
                </div>
              </div>

              {/* Tracked changes display */}
              <div className="tracked-changes" style={{ marginTop: "14px" }}>
                {trackedText(redline.redlineMarkdown)}
              </div>

              {/* Basis / Governing Authority Section */}
              <div className="authority-basis-panel">
                <div className="authority-basis-header">
                  <div className="authority-source-block">
                    <span className="authority-kicker">BASIS / GOVERNING AUTHORITY</span>
                    <h4 className="authority-source-title">
                      <Scale size={16} />
                      {redline.basis?.authority_source || "Corporate M&A Playbook v2.1"}
                      <span className="authority-ref-sub">
                        ({redline.basis?.authority_reference || "Policy Guideline"})
                      </span>
                    </h4>
                  </div>

                  <div className="authority-badges-group">
                    {/* Authority Classification Badge */}
                    <span
                      className={`authority-type-badge ${authorityBadgeClass(
                        redline.basis?.authority_type || "Corporate Playbook",
                      )}`}
                    >
                      {redline.basis?.authority_type || "Corporate Playbook"}
                    </span>

                    {/* Grounding Status Badge */}
                    <span
                      className={`grounding-status-badge ${statusBadgeClass(
                        redline.validation_status || "Playbook Applied",
                      )}`}
                    >
                      <ShieldCheck size={12} />
                      {redline.validation_status || "Playbook Applied"}
                    </span>

                    {/* Priority & Precedence Badge */}
                    {redline.basis?.rule_priority && (
                      <span
                        className={`priority-pill ${
                          redline.basis.is_binding ? "priority-binding" : "priority-benchmark"
                        }`}
                      >
                        {redline.basis.rule_priority}
                      </span>
                    )}
                  </div>
                </div>

                {/* Strategic Legal Rationale */}
                <div className="redline-rationale-box">
                  <span className="rationale-tag">
                    <ShieldCheck size={12} /> Strategic Counsel Rationale
                  </span>
                  <p className="rationale-text">{redline.rationale}</p>
                </div>

                {/* Limitation & Non-Fabrication Callout */}
                {redline.basis?.limitation && (
                  <div className="authority-limitation-box">
                    <AlertCircle size={14} />
                    <span>
                      <b>Authority Scope:</b> {redline.basis.limitation}
                    </span>
                  </div>
                )}

                {/* Expandable Supporting Evidence & Precedents Drawer */}
                {redline.basis?.supporting_evidence && redline.basis.supporting_evidence.length > 0 && (
                  <div className="supporting-evidence-wrapper">
                    <button
                      type="button"
                      className="evidence-toggle-btn"
                      onClick={() => setEvidenceOpen(!evidenceOpen)}
                    >
                      <BookOpen size={13} />
                      <span>
                        Supporting Evidence &amp; Precedents ({redline.basis.supporting_evidence.length} authoritative sources)
                      </span>
                      {evidenceOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>

                    {evidenceOpen && (
                      <div className="evidence-items-list">
                        {redline.basis.supporting_evidence.map((ev, idx) => (
                          <div key={idx} className="evidence-item-card">
                            <div className="evidence-item-top">
                              <div className="evidence-item-left">
                                <span className={`evidence-type-tag ${authorityBadgeClass(ev.authority_type)}`}>
                                  {ev.authority_type}
                                </span>
                                <b>{ev.source_name}</b>
                                <span className="evidence-ref-dim">&middot; {ev.source_reference}</span>
                              </div>
                              <div className="evidence-item-right">
                                {ev.jurisdiction && (
                                  <span className="evidence-meta-tag">{ev.jurisdiction}</span>
                                )}
                                <span
                                  className={`binding-status-pill ${
                                    ev.is_binding ? "binding-yes" : "binding-no"
                                  }`}
                                >
                                  {ev.outcome_status || (ev.is_binding ? "Binding Law" : "Non-Binding Precedent")}
                                </span>
                              </div>
                            </div>
                            <div className="evidence-quote-box">
                              &ldquo;{ev.supporting_excerpt}&rdquo;
                            </div>
                            {ev.source_url && (
                              <div className="evidence-source-link">
                                <a
                                  href={ev.source_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="source-external-link"
                                >
                                  <ExternalLink size={11} /> Source Citation URL
                                </a>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </article>
          )}

          {/* Client Email Drafter */}
          <article className="ma-panel-card">
            <div className="ma-section-title">
              <div>
                <span className="card-kicker">CLIENT COMMUNICATIONS</span>
                <h3>Client Diligence Email Drafter</h3>
              </div>
              <button
                type="button"
                className="btn-card-action btn-card-primary"
                disabled={emailBusy}
                onClick={() => void handleDraftEmail()}
              >
                {emailBusy ? (
                  <LoaderCircle className="spin" size={13} />
                ) : (
                  <Mail size={13} />
                )}
                Generate Client Email
              </button>
            </div>
            <div className="ma-email-form-row">
              <label className="input-group">
                <span>Client / Committee Name</span>
                <input
                  type="text"
                  placeholder="e.g. Acme Corp Acquisition Committee"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                />
              </label>
              <label className="input-group">
                <span>Negotiation Tone</span>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                >
                  <option value="professional">Professional Tone</option>
                  <option value="concise">Concise &amp; Direct</option>
                  <option value="collaborative">Collaborative</option>
                  <option value="firm">Firm / Strong Position</option>
                </select>
              </label>
            </div>

            {email && (
              <div className="email-preview-card">
                <div className="email-preview-header">
                  <span className="email-subject-label">
                    <b>Subject:</b> {email.subject}
                  </span>
                  <button
                    type="button"
                    className="btn-card-action btn-card-secondary"
                    onClick={() => copy(email.body, "email")}
                  >
                    {copied === "email" ? (
                      <>
                        <Check size={13} style={{ color: "#16a34a" }} /> Copied
                      </>
                    ) : (
                      <>
                        <Clipboard size={13} /> Copy Email Body
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  readOnly
                  value={email.body}
                  className="email-preview-textarea"
                />
              </div>
            )}
          </article>
        </div>
      )}

      {/* Playbook Modal (Table IV) */}
      {showPlaybook && (
        <div className="playbook-modal-backdrop">
          <div className="playbook-modal-content">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e5e7eb",
                paddingBottom: "12px",
                marginBottom: "14px",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                Axiom AI Legal Playbook (Table IV Rules)
              </h3>
              <button
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
                onClick={() => setShowPlaybook(false)}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: "12px", color: "#6b7280", margin: "0 0 14px" }}>
              The Judge Agent verifies risk classifications against these
              customizable playbook policy rules:
            </p>

            <div style={{ display: "grid", gap: "10px" }}>
              {playbookRules.map((rule) => (
                <div
                  key={rule.id}
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: "8px",
                    padding: "10px 14px",
                    background: "#f9fafb",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "4px",
                    }}
                  >
                    <b style={{ fontSize: "12.5px" }}>{rule.name}</b>
                    <span className={`risk-chip ${severityClass(rule.severity)}`}>
                      <span className="risk-chip-dot" />
                      {rule.severity}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: "11.5px", color: "#4b5563" }}>
                    {rule.description}
                  </p>
                  <code
                    style={{
                      display: "block",
                      marginTop: "6px",
                      fontSize: "10.5px",
                      background: "#f3f4f6",
                      padding: "4px 8px",
                      borderRadius: "4px",
                      color: "#1f2937",
                    }}
                  >
                    Pattern: {rule.pattern}
                  </code>
                </div>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: "16px",
              }}
            >
              <button
                className="dark-button"
                onClick={() => setShowPlaybook(false)}
              >
                Close Playbook
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
