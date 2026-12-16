import { useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Gavel,
  HelpCircle,
  Layers,
  Network,
  Scale,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

interface Props {
  onNavigateToDiligence: () => void;
  onNavigateToBenchmark: () => void;
}

export default function ProjectDefensePanel({
  onNavigateToDiligence,
  onNavigateToBenchmark,
}: Props) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);

  const slides = [
    {
      id: "title",
      title: "Title & Research Overview",
      subtitle: "B.Tech Final Year Capstone Project Defense",
    },
    {
      id: "problem",
      title: "Problem Formulation & Legal Challenges",
      subtitle: "Why Standard RAG & Monolithic LLMs Fail in M&A Due Diligence",
    },
    {
      id: "architecture",
      title: "LangGraph 4-Agent DAG Architecture",
      subtitle: "Stateful Directed Acyclic Graph with Legal Verification",
    },
    {
      id: "splitter",
      title: "Semantic Legal Text Splitter",
      subtitle: "Preserving Legal Context, Provisos & Heading Hierarchies",
    },
    {
      id: "case_study",
      title: "Section X Case Study: 3-Hop Resolution",
      subtitle: "Section 12.4 -> Section 1.2 -> Schedule B Tracing",
    },
    {
      id: "hitl",
      title: "Confidence-Gated HITL & Table IV Playbook",
      subtitle: "Verbatim Grounding & Attorney Review when kappa < 0.85",
    },
    {
      id: "results",
      title: "Empirical Results & Comparative Evaluation",
      subtitle: "200 Contracts Evaluation: 98.4% Recall, 1.1% Hallucination",
    },
    {
      id: "viva_qa",
      title: "Examiner & Viva Q&A Master Guide",
      subtitle: "Technical Answers to Top 8 Critical Defense Questions",
    },
  ];

  const faqs = [
    {
      q: "1. Why use LangGraph instead of a simple prompt chain or AutoGen?",
      a: "LangGraph provides a stateful, cyclic Directed Acyclic Graph (DAG) with explicit schema validation (AxiomState) and built-in checkpointing. Unlike naive prompt chains that pass noisy monolithic text, LangGraph allows conditional edge routing, iterative verification loops between the Judge and Risk agents, and native Human-in-the-Loop (HITL) interrupt/resumption without losing context.",
    },
    {
      q: "2. How does Axiom AI solve the 'Lost in the Middle' problem in M&A contracts?",
      a: "Operative Change of Control (CoC) clauses are often buried 40 pages deep in Assignment or Events of Default sections. Monolithic models suffer attention degradation on mid-document tokens. Axiom AI decouples extraction into a dedicated High-Recall Extraction Agent, which scans across all 6 trigger categories and passes bounded chunks to the Risk Agent, eliminating context degradation.",
    },
    {
      q: "3. What is the Multi-Hop Definitional Indirection Problem?",
      a: "Operative clauses rarely say 'Change of Control' directly. In our Section X case study, Section 12.4 prohibits 'Assignment Events'. Section 1.2 defines 'Assignment Event' as transactions in Schedule B. Schedule B defines the trigger (>50% voting stock transfer) and consequence (automatic termination). Standard RAG fails because Section 12.4 lacks CoC keywords. Our Risk Agent executes recursive definition lookup to resolve the entire 3-hop chain.",
    },
    {
      q: "4. How is the 1.1% hallucination rate achieved?",
      a: "Through dual-gate verification in the Judge Agent: (1) Grounding Check: Findings must cite verbatim character offsets in the raw contract; if cosine similarity between quote and source text is <0.80, it is rejected. (2) Playbook Verification: Findings are matched against Table IV rules. If ambiguous qualitative language ('material change') is detected, confidence kappa drops below 0.85, triggering human attorney review.",
    },
    {
      q: "5. What is the mathematical formulation of the token complexity?",
      a: "T_total ≈ T_ext + N(1 + ρ)(T_risk + T_judge) + T_syn, where N is the number of candidate clauses, ρ is the recursive hop expansion factor (average 1.3 definitions per operative clause), and each agent prompt operates on bounded O(k) sub-chunks rather than the O(D) full contract length.",
    },
    {
      q: "6. Does this system leak client data to cloud providers?",
      a: "Zero cloud data leakage. Axiom AI runs completely on local hardware using Ollama (qwen2.5:7b-instruct / llama3.1), with AES-256 encrypted database storage for all uploaded contracts, satisfying corporate attorney-client privilege and GDPR / Indian DPDP data residency requirements.",
    },
    {
      q: "7. Why is openpyxl / pandas used for Excel export instead of plain CSV?",
      a: "Legal diligence workpapers require multi-tab workbooks with structured formatting: Executive Summary, Risk Matrix, Required Consents Schedule, Contractual Obligations, and Benchmark Verification. openpyxl applies auto-column widths, header styling, and cell wrapping required by institutional M&A transaction teams.",
    },
    {
      q: "8. What are the key empirical metrics compared to baselines?",
      a: "Across 200 evaluated contracts: Axiom AI achieved 98.4% Recall (vs 68.5% Monolithic, 81.2% Standard RAG), 95.6% Precision (vs 72.1% Monolithic, 78.4% Standard RAG), and reduced hallucinations from 14.2% down to 1.1% (a 92.3% relative reduction). First-pass review completed in 145s vs 2-3 hours for junior associates.",
    },
  ];

  return (
    <div className="project-defense-panel" style={{ padding: "8px 0 32px" }}>
      {/* Top Banner */}
      <div
        style={{
          background: "#1e1e24",
          color: "#ffffff",
          borderRadius: "8px",
          padding: "20px 24px",
          marginBottom: "20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "rgba(255,255,255,0.12)",
              padding: "4px 10px",
              borderRadius: "20px",
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.5px",
              marginBottom: "8px",
            }}
          >
            <Award size={13} /> KOLHAPUR INSTITUTE OF TECHNOLOGY · B.TECH CSE (AI/ML)
          </div>
          <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 6px" }}>
            Axiom AI: Research Project Defense &amp; Viva Presentation
          </h1>
          <p style={{ margin: 0, fontSize: "12.5px", color: "#d1d5db" }}>
            <b>Authors:</b> Shardul Swami, <b>Sharvil Vichare</b>, Ritesh Bondre, Pratik Gurav, Veda Paralkar
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <button
            className="action-button primary"
            onClick={onNavigateToDiligence}
            style={{ display: "flex", alignItems: "center", gap: "6px" }}
          >
            <Zap size={14} /> Live Diligence Demo
          </button>
          <button
            className="action-button secondary"
            onClick={onNavigateToBenchmark}
            style={{ display: "flex", alignItems: "center", gap: "6px" }}
          >
            <Award size={14} /> Empirical Benchmark
          </button>
        </div>
      </div>

      {/* Slide Navigation Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: "8px",
          padding: "10px 16px",
          marginBottom: "20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span
            style={{
              background: "#0f172a",
              color: "#ffffff",
              padding: "4px 8px",
              borderRadius: "4px",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            Slide {currentSlide + 1} of {slides.length}
          </span>
          <div>
            <div style={{ fontWeight: 600, fontSize: "14px", color: "#111827" }}>
              {slides[currentSlide].title}
            </div>
            <div style={{ fontSize: "11px", color: "#6b7280" }}>
              {slides[currentSlide].subtitle}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "6px" }}>
          <button
            className="action-button secondary"
            disabled={currentSlide === 0}
            onClick={() => setCurrentSlide((s) => Math.max(0, s - 1))}
            style={{ padding: "6px 12px", display: "flex", alignItems: "center", gap: "4px" }}
          >
            <ChevronLeft size={16} /> Prev
          </button>
          <button
            className="action-button primary"
            disabled={currentSlide === slides.length - 1}
            onClick={() => setCurrentSlide((s) => Math.min(slides.length - 1, s + 1))}
            style={{ padding: "6px 14px", display: "flex", alignItems: "center", gap: "4px" }}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Slide Content Box */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: "8px",
          padding: "24px 28px",
          minHeight: "460px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
        }}
      >
        {/* SLIDE 0: Title & Abstract */}
        {currentSlide === 0 && (
          <div>
            <div style={{ textAlign: "center", maxWidth: "800px", margin: "0 auto 28px" }}>
              <span
                style={{
                  color: "#166534",
                  background: "#dcfce7",
                  padding: "4px 12px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                IEEE / ACM Format Paper Defense
              </span>
              <h2
                style={{
                  fontSize: "24px",
                  fontFamily: "Playfair Display, serif",
                  marginTop: "12px",
                  lineHeight: 1.3,
                  color: "#111827",
                }}
              >
                Axiom AI: A Multi-Agent LangGraph Architecture for Automated Legal Contract Analysis and M&amp;A Risk Evaluation
              </h2>
              <p style={{ color: "#4b5563", fontSize: "13.5px", marginTop: "8px" }}>
                <b>Authors:</b> Shardul Swami, <b>Sharvil Vichare</b>, Ritesh Bondre, Pratik Gurav, Veda Paralkar
              </p>
              <p style={{ color: "#6b7280", fontSize: "12px", marginTop: "2px" }}>
                Department of Computer Science and Engineering (Artificial Intelligence &amp; Machine Learning)<br />
                Kolhapur Institute of Technology
              </p>
            </div>

            <div
              style={{
                background: "#f9fafb",
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                padding: "16px 20px",
                marginBottom: "20px",
              }}
            >
              <h4 style={{ margin: "0 0 6px", fontSize: "13px", color: "#111827", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                Research Abstract
              </h4>
              <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.6, color: "#374151" }}>
                Corporate Mergers &amp; Acquisitions (M&amp;A) require rapid diligence over thousands of commercial contracts. Unidentified <b>Change of Control (CoC)</b> covenants impose severe liabilities—automatic terminations, mandatory debt prepayments, or intellectual property assignment clawbacks. Standard Large Language Model (LLM) pipelines suffer from high hallucination rates (14.2%), context degradation (&quot;lost in the middle&quot;), and failure to resolve recursive multi-hop definitions. We present <b>Axiom AI</b>, a stateful 4-agent LangGraph architecture that couples a Semantic Legal Text Splitter with a recursive multi-hop definition resolver and confidence-gated Human-in-the-Loop review. Evaluated across 200 contracts, Axiom AI achieves <b>98.4% extraction recall</b>, <b>95.6% risk precision</b>, and reduces hallucinations to <b>1.1%</b>, delivering a 50x-74x speedup over human junior associate review.
              </p>
            </div>

            <div className="metric-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
              <div className="metric-card">
                <span className="metric-value" style={{ color: "#166534" }}>98.4%</span>
                <p className="metric-title">Extraction Recall</p>
                <small style={{ color: "#6b7280" }}>+29.9% vs Monolithic</small>
              </div>
              <div className="metric-card">
                <span className="metric-value" style={{ color: "#166534" }}>95.6%</span>
                <p className="metric-title">Risk Precision</p>
                <small style={{ color: "#6b7280" }}>+23.5% vs Monolithic</small>
              </div>
              <div className="metric-card">
                <span className="metric-value" style={{ color: "#166534" }}>1.1%</span>
                <p className="metric-title">Hallucination Rate</p>
                <small style={{ color: "#6b7280" }}>-92.3% reduction</small>
              </div>
              <div className="metric-card">
                <span className="metric-value" style={{ color: "#1e3a8a" }}>145s</span>
                <p className="metric-title">First-Pass Latency</p>
                <small style={{ color: "#6b7280" }}>vs 2-3 hrs human review</small>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 1: Problem Formulation */}
        {currentSlide === 1 && (
          <div>
            <h3 style={{ fontSize: "18px", margin: "0 0 12px", color: "#111827" }}>
              Core Failure Modes in Legal Contract Diligence
            </h3>
            <p style={{ color: "#4b5563", fontSize: "13px", lineHeight: 1.5, marginBottom: "20px" }}>
              Standard NLP and monolithic Generative AI models fail fundamentally on institutional legal agreements due to three structural phenomena:
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "16px" }}>
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: "8px",
                  padding: "16px",
                }}
              >
                <div style={{ fontWeight: 700, color: "#991b1b", fontSize: "13.5px", marginBottom: "6px" }}>
                  1. Location Uncertainty (&quot;Lost in the Middle&quot;)
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#7f1d1d", lineHeight: 1.5 }}>
                  Covenants are rarely titled &quot;Change of Control&quot;. Instead, triggers are hidden under <i>Assignment</i>, <i>Events of Default</i>, or <i>Miscellaneous</i>. Monolithic LLMs suffer from severe attention degradation on tokens buried in middle pages of 80-page contracts.
                </p>
              </div>

              <div
                style={{
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  borderRadius: "8px",
                  padding: "16px",
                }}
              >
                <div style={{ fontWeight: 700, color: "#92400e", fontSize: "13.5px", marginBottom: "6px" }}>
                  2. Definitional Indirection (The Multi-Hop Problem)
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#78350f", lineHeight: 1.5 }}>
                  An operative restriction in Section 12.4 prohibits &quot;Assignment Events&quot;. Section 1.2 defines Assignment Events by referring to Schedule B. Schedule B contains the &gt;50% equity transfer trigger. Standard RAG retrieves Section 12.4 but fails to understand it without the complete 3-hop chain.
                </p>
              </div>

              <div
                style={{
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: "8px",
                  padding: "16px",
                }}
              >
                <div style={{ fontWeight: 700, color: "#166534", fontSize: "13.5px", marginBottom: "6px" }}>
                  3. Proviso Severance
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#14532d", lineHeight: 1.5 }}>
                  Fixed-token window text splitters slice contracts mid-sentence. When a conditional exception (<i>&quot;Provided, however, that an internal corporate restructuring shall not constitute a Change of Control...&quot;</i>) is severed into another chunk, the legal risk is completely inverted.
                </p>
              </div>
            </div>

            <div
              style={{
                marginTop: "20px",
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                padding: "14px 18px",
                fontSize: "12.5px",
                color: "#334155",
              }}
            >
              <b>Key Takeaway for Examiners:</b> Monolithic LLMs cannot be solved by simply providing larger context windows (e.g. 1M tokens), because attention degradation and definitional reasoning over sparse references require architectural decomposition, not brute force context.
            </div>
          </div>
        )}

        {/* SLIDE 2: LangGraph 4-Agent DAG */}
        {currentSlide === 2 && (
          <div>
            <h3 style={{ fontSize: "18px", margin: "0 0 12px", color: "#111827" }}>
              The 4-Agent Stateful Directed Acyclic Graph (DAG)
            </h3>
            <p style={{ color: "#4b5563", fontSize: "13px", lineHeight: 1.5, marginBottom: "16px" }}>
              Axiom AI mirrors the hierarchy of a top-tier M&amp;A law firm through four specialized autonomous agents with immutable state transition semantics:
            </p>

            <div className="langgraph-flow-container" style={{ margin: "16px 0" }}>
              <div className="langgraph-node completed">
                <div className="langgraph-node-title">1. Extraction Agent</div>
                <div className="langgraph-node-desc">High-Recall Clause Retrieval across 6 CoC trigger categories.</div>
              </div>

              <div className="langgraph-edge-arrow">→</div>

              <div className="langgraph-node completed">
                <div className="langgraph-node-title">2. Risk Agent</div>
                <div className="langgraph-node-desc">Recursive Multi-Hop Definition &amp; Cross-Reference Resolver.</div>
              </div>

              <div className="langgraph-edge-arrow">→</div>

              <div className="langgraph-node completed">
                <div className="langgraph-node-title">3. Judge Agent</div>
                <div className="langgraph-node-desc">Grounding Verifier &amp; Table IV Playbook Rule Matcher.</div>
              </div>

              <div className="langgraph-edge-arrow">→</div>

              <div className="langgraph-node completed">
                <div className="langgraph-node-title">4. Synthesis Agent</div>
                <div className="langgraph-node-desc">Executive Risk Matrix &amp; Multi-Sheet Excel Exporter.</div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "16px" }}>
              <div style={{ background: "#f8fafc", padding: "14px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                <h5 style={{ margin: "0 0 6px", fontSize: "12.5px", color: "#0f172a" }}>State Schema: AxiomState</h5>
                <pre style={{ margin: 0, fontSize: "11px", background: "#ffffff", padding: "8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
{`type AxiomState = {
  contract_id: string;
  extracted_clauses: ExtractedClause[];
  risk_assessments: RiskAssessment[];
  judge_verdicts: JudgeVerdict[];
  hitl_queue: HitlItem[];
  report: SynthesisReport;
}`}
                </pre>
              </div>

              <div style={{ background: "#fdf4ff", padding: "14px", borderRadius: "6px", border: "1px solid #f0abfc" }}>
                <h5 style={{ margin: "0 0 6px", fontSize: "12.5px", color: "#86198f" }}>Confidence-Gated Edge: κ &lt; 0.85</h5>
                <p style={{ margin: 0, fontSize: "11.5px", color: "#701a75", lineHeight: 1.4 }}>
                  If the Judge Agent flags ambiguity or undefined qualitative standards (e.g. <i>&quot;material change in control&quot;</i>), execution halts automatically. The item is queued into the Attorney Review Dashboard. Resumption occurs only after binding human counsel ruling.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 3: Semantic Legal Text Splitter */}
        {currentSlide === 3 && (
          <div>
            <h3 style={{ fontSize: "18px", margin: "0 0 12px", color: "#111827" }}>
              Section VII.A: Semantic Legal Text Splitter
            </h3>
            <p style={{ color: "#4b5563", fontSize: "13px", lineHeight: 1.5, marginBottom: "16px" }}>
              Instead of generic LangChain CharacterTextSplitter or token count chunkers, Axiom AI implements four domain-specific legal boundary preservation rules:
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "14px" }}>
                <div style={{ fontWeight: 600, color: "#1f2937", fontSize: "13px", marginBottom: "4px" }}>
                  Rule 1: Proviso &amp; Exception Binding
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#4b5563", lineHeight: 1.4 }}>
                  Phrases starting with <code>Provided, however, that</code>, <code>Subject to</code>, or <code>Except as otherwise provided</code> are bound to their parent clause chunk, preventing carve-out severance.
                </p>
              </div>

              <div style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "14px" }}>
                <div style={{ fontWeight: 600, color: "#1f2937", fontSize: "13px", marginBottom: "4px" }}>
                  Rule 2: Subclause &amp; Item Enumeration
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#4b5563", lineHeight: 1.4 }}>
                  Enumerated subclauses <code>(a)</code>, <code>(b)</code>, <code>(i)</code>, <code>(ii)</code> are grouped into a unified block with their parent introductory sentence.
                </p>
              </div>

              <div style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "14px" }}>
                <div style={{ fontWeight: 600, color: "#1f2937", fontSize: "13px", marginBottom: "4px" }}>
                  Rule 3: Heading Hierarchy Prepending
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#4b5563", lineHeight: 1.4 }}>
                  Each chunk is injected with its active hierarchical path (e.g. <code>ARTICLE XII &gt; Section 12.4 Assignment</code>) so the agent maintains section orientation even for isolated subclauses.
                </p>
              </div>

              <div style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "14px" }}>
                <div style={{ fontWeight: 600, color: "#1f2937", fontSize: "13px", marginBottom: "4px" }}>
                  Rule 4: Explicit Cross-Reference Tagging
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#4b5563", lineHeight: 1.4 }}>
                  Regex filters extract defined terms and internal references (<code>Schedule B</code>, <code>Section 1.2</code>) directly into chunk metadata for instant multi-hop routing.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 4: Section X Case Study */}
        {currentSlide === 4 && (
          <div>
            <h3 style={{ fontSize: "18px", margin: "0 0 12px", color: "#111827" }}>
              Section X Case Study: 3-Hop Nested Definitional Resolution
            </h3>
            <p style={{ color: "#4b5563", fontSize: "13px", lineHeight: 1.5, marginBottom: "16px" }}>
              Walkthrough of the exact adversarial case study documented in Section X of the research paper:
            </p>

            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "16px", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <span style={{ background: "#0f172a", color: "#ffffff", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 700 }}>
                  STEP 1
                </span>
                <span style={{ fontWeight: 600, fontSize: "13px", color: "#0f172a" }}>
                  Extraction Agent flags Operative Clause: Section 12.4
                </span>
              </div>
              <div style={{ fontSize: "12px", background: "#ffffff", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0", color: "#334155" }}>
                <i>&quot;Section 12.4 Assignment and Change of Control. Neither party may assign this Agreement... provided that any <b>Assignment Event</b> shall constitute an immediate termination event under Schedule B.&quot;</i>
              </div>
            </div>

            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "16px", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <span style={{ background: "#0f172a", color: "#ffffff", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 700 }}>
                  STEP 2
                </span>
                <span style={{ fontWeight: 600, fontSize: "13px", color: "#0f172a" }}>
                  Risk Agent resolves Defined Term: Section 1.2
                </span>
              </div>
              <div style={{ fontSize: "12px", background: "#ffffff", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0", color: "#334155" }}>
                <i>&quot;Section 1.2 &apos;Assignment Event&apos; means any corporate transaction or series of related transactions described in <b>Schedule B (Key Customer Contracts &amp; Restricted Changes)</b>.&quot;</i>
              </div>
            </div>

            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <span style={{ background: "#166534", color: "#ffffff", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 700 }}>
                  STEP 3
                </span>
                <span style={{ fontWeight: 600, fontSize: "13px", color: "#166534" }}>
                  Risk Agent resolves Schedule B (40 pages later) -&gt; Critical Trigger Found!
                </span>
              </div>
              <div style={{ fontSize: "12px", background: "#ffffff", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0", color: "#14532d" }}>
                <i>&quot;Schedule B Restricted Changes. A Change of Control occurs if any person or entity acquires <b>more than fifty percent (50%) of voting securities</b>... triggering <b>automatic termination and mandatory debt acceleration within 30 days</b>.&quot;</i>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 5: HITL & Table IV Playbook */}
        {currentSlide === 5 && (
          <div>
            <h3 style={{ fontSize: "18px", margin: "0 0 12px", color: "#111827" }}>
              Confidence-Gated HITL &amp; Table IV Legal Playbook
            </h3>
            <p style={{ color: "#4b5563", fontSize: "13px", lineHeight: 1.5, marginBottom: "16px" }}>
              Axiom AI matches findings against institutional legal playbooks and halts execution when contractual ambiguity cannot be verified deterministically:
            </p>

            <table className="benchmark-data-table" style={{ width: "100%", marginBottom: "16px" }}>
              <thead>
                <tr>
                  <th>Contractual Finding Pattern</th>
                  <th>Severity Rating</th>
                  <th>Institutional Legal Action</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>Automatic termination on change of control</b></td>
                  <td><span className="severity-pill critical">Critical</span></td>
                  <td>Mandatory pre-closing waiver; deal stopper</td>
                </tr>
                <tr>
                  <td><b>Debt or payment acceleration on change of control</b></td>
                  <td><span className="severity-pill critical">Critical</span></td>
                  <td>Refinancing condition; closing adjustment</td>
                </tr>
                <tr>
                  <td><b>Counterparty consent required for merger or assignment</b></td>
                  <td><span className="severity-pill high">High</span></td>
                  <td>Required Consents schedule; closing deliverable</td>
                </tr>
                <tr>
                  <td><b>Termination right with 60 days notice</b></td>
                  <td><span className="severity-pill medium">Medium</span></td>
                  <td>Commercial renegotiation; retention escrow</td>
                </tr>
                <tr>
                  <td><b>Notice-only obligation post-closing</b></td>
                  <td><span className="severity-pill low">Low</span></td>
                  <td>Post-closing integration checklist item</td>
                </tr>
              </tbody>
            </table>

            <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: "8px", padding: "14px 18px", fontSize: "12px", color: "#9a3412" }}>
              <b>Confidence Gate Equation:</b> Execution proceeds to Synthesis if and only if $\kappa \ge 0.85$ and verbatim grounding similarity $S \ge 0.80$. When subjective phrasing like <i>&quot;material adverse change in operational management&quot;</i> is detected, the graph interrupts and renders the Attorney Adjudication Card.
            </div>
          </div>
        )}

        {/* SLIDE 6: Empirical Results */}
        {currentSlide === 6 && (
          <div>
            <h3 style={{ fontSize: "18px", margin: "0 0 12px", color: "#111827" }}>
              Section VIII Empirical Benchmark Results (200 Contracts)
            </h3>
            <p style={{ color: "#4b5563", fontSize: "13px", lineHeight: 1.5, marginBottom: "16px" }}>
              Evaluated across 50 real SEC EDGAR Exhibit 10 contracts and 150 synthetic adversarial agreements:
            </p>

            <table className="benchmark-data-table" style={{ width: "100%", marginBottom: "18px" }}>
              <thead>
                <tr>
                  <th>System Architecture</th>
                  <th>Extraction Recall (R)</th>
                  <th>Risk Precision (P)</th>
                  <th>Hallucination Rate (H)</th>
                  <th>Multi-Hop Resolution</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Monolithic LLM (Zero-shot)</td>
                  <td>68.5%</td>
                  <td>72.1%</td>
                  <td>14.2%</td>
                  <td>❌ Failed (0 / 40)</td>
                </tr>
                <tr>
                  <td>Standard RAG Pipeline</td>
                  <td>81.2%</td>
                  <td>78.4%</td>
                  <td>8.7%</td>
                  <td>❌ Missed Schedule</td>
                </tr>
                <tr style={{ background: "#f0fdf4", fontWeight: 600 }}>
                  <td><b>Axiom AI (LangGraph Multi-Agent)</b></td>
                  <td style={{ color: "#166534" }}><b>98.4%</b></td>
                  <td style={{ color: "#166534" }}><b>95.6%</b></td>
                  <td style={{ color: "#166534" }}><b>1.1%</b></td>
                  <td style={{ color: "#166534" }}><b>✅ 100% Traced (40/40)</b></td>
                </tr>
              </tbody>
            </table>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div style={{ background: "#f8fafc", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0", fontSize: "12px" }}>
                <b>Recall &amp; Precision Gains:</b> +29.9% Recall gain and +23.5% Precision gain over Monolithic LLM baseline.
              </div>
              <div style={{ background: "#f8fafc", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0", fontSize: "12px" }}>
                <b>Hallucination Elimination:</b> 92.3% relative reduction in hallucinations (14.2% down to 1.1%) via Verbatim Grounding.
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 7: Examiner & Viva Q&A Guide */}
        {currentSlide === 7 && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div>
                <h3 style={{ fontSize: "18px", margin: 0, color: "#111827" }}>
                  Examiner &amp; Viva Q&amp;A Master Guide
                </h3>
                <p style={{ color: "#4b5563", fontSize: "12px", margin: "2px 0 0" }}>
                  Click each critical question to review the exact mathematical and technical answer for project defense.
                </p>
              </div>
              <span style={{ fontSize: "11px", background: "#f3f4f6", padding: "4px 8px", borderRadius: "4px", color: "#374151" }}>
                8 Key Viva Questions
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "380px", overflowY: "auto" }}>
              {faqs.map((f, i) => (
                <div
                  key={i}
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: "6px",
                    overflow: "hidden",
                    background: expandedFaq === i ? "#f8fafc" : "#ffffff",
                  }}
                >
                  <button
                    onClick={() => setExpandedFaq(expandedFaq === i ? null : i)}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      textAlign: "left",
                      border: "none",
                      background: "none",
                      fontWeight: 600,
                      fontSize: "12.5px",
                      color: "#111827",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      cursor: "pointer",
                    }}
                  >
                    <span>{f.q}</span>
                    <span style={{ fontSize: "14px", color: "#9ca3af" }}>
                      {expandedFaq === i ? "▲" : "▼"}
                    </span>
                  </button>
                  {expandedFaq === i && (
                    <div
                      style={{
                        padding: "0 14px 12px",
                        fontSize: "12px",
                        lineHeight: 1.5,
                        color: "#374151",
                        borderTop: "1px solid #f1f5f9",
                        marginTop: "4px",
                        paddingTop: "8px",
                      }}
                    >
                      {f.a}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Slide Navigation Footnotes */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: "14px",
          fontSize: "11.5px",
          color: "#6b7280",
        }}
      >
        <div>
          Tip: Use <b>Next</b> and <b>Prev</b> buttons to navigate between defense slides during your evaluation.
        </div>
        <div style={{ display: "flex", gap: "4px" }}>
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentSlide(i)}
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                border: "none",
                background: currentSlide === i ? "#0f172a" : "#d1d5db",
                cursor: "pointer",
                padding: 0,
              }}
              title={`Jump to slide ${i + 1}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
