import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Database,
  ExternalLink,
  FileCheck,
  FileText,
  History,
  Layers,
  LoaderCircle,
  Play,
  Scale,
  Sparkles,
  Zap,
} from "lucide-react";

type BenchmarkMetrics = {
  architecture: string;
  recall: number;
  precision: number;
  hallucinationRate: number;
  avgLatencySeconds: number;
  multiHopResolution: boolean;
  groundingVerified: boolean;
};

type BenchmarkSummary = {
  title: string;
  dataset_composition: { source: string; count: number; share: string }[];
  comparative_table: BenchmarkMetrics[];
  improvements_over_baselines: {
    versus: string;
    recall_gain: string;
    precision_gain: string;
    hallucination_reduction: string;
  }[];
  case_study: {
    name: string;
    contract_title: string;
    description: string;
    steps: {
      step: number;
      agent: string;
      action: string;
      target: string;
      outcome: string;
    }[];
  };
};

type Props = {
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onNavigateToDiligence: () => void;
  onRefreshDocs: () => void;
};

export default function ResearchBenchmarkPanel({
  api,
  onNavigateToDiligence,
  onRefreshDocs,
}: Props) {
  const [data, setData] = useState<BenchmarkSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [sampleLoading, setSampleLoading] = useState<string | null>(null);
  const [sampleLoaded, setSampleLoaded] = useState<string | null>(null);
  const [liveEvalLoading, setLiveEvalLoading] = useState(false);
  const [liveEvalResult, setLiveEvalResult] = useState<any>(null);

  useEffect(() => {
    void api("/api/ma/benchmark/summary")
      .then(async (r) => {
        if (r.ok) {
          const res = await r.json();
          setData(res);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const loadSampleContract = async (
    type: "adversarial_case_study" | "ambiguous_hitl",
  ) => {
    setSampleLoading(type);
    try {
      const res = await api("/api/ma/benchmark/load-sample", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (res.ok) {
        setSampleLoaded(type);
        onRefreshDocs();
        window.setTimeout(() => setSampleLoaded(null), 3000);
      }
    } finally {
      setSampleLoading(null);
    }
  };

  const runLiveComparison = async () => {
    setLiveEvalLoading(true);
    setLiveEvalResult(null);
    try {
      const res = await api("/api/ma/benchmark/run-live", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setLiveEvalResult(await res.json());
      }
    } finally {
      setLiveEvalLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "40px", textAlign: "center", color: "#6b7280" }}>
        <LoaderCircle className="spin" size={24} style={{ margin: "0 auto 10px" }} />
        <p>Loading research benchmark data and empirical evaluations…</p>
      </div>
    );
  }

  return (
    <section className="ma-review-panel">
      {/* Paper Header */}
      <header className="ma-workflow-header">
        <div>
          <span className="eyebrow">
            <Award size={14} /> RESEARCH PAPER BENCHMARK &amp; EVALUATION
          </span>
          <h2 style={{ fontSize: "22px", marginTop: "4px" }}>
            Axiom AI: A Multi-Agent LangGraph Architecture for Automated Legal
            Contract Analysis and M&amp;A Risk Evaluation
          </h2>
          <p style={{ color: "#4b5563", fontSize: "12.5px", marginTop: "4px" }}>
            <b>Authors:</b> Shardul Swami, <b>Sharvil Vichare</b>, Ritesh
            Bondre, Pratik Gurav, Veda Paralkar · <i>Dept. of CSE (AI/ML), Kolhapur Institute of Technology</i>
          </p>
        </div>
      </header>

      {/* Summary Stat Grid */}
      <div className="metric-grid" style={{ marginBottom: "16px" }}>
        <article className="metric-card">
          <div className="metric-head">
            <span className="metric-value" style={{ color: "#166534" }}>98.4%</span>
            <span className="metric-select">Table VII</span>
          </div>
          <p className="metric-title">Extraction Recall (R)</p>
          <small style={{ color: "#6b7280", fontSize: "11px" }}>
            vs 68.5% Monolithic (+29.9 pts gain)
          </small>
        </article>
        <article className="metric-card">
          <div className="metric-head">
            <span className="metric-value" style={{ color: "#166534" }}>95.6%</span>
            <span className="metric-select">Table VII</span>
          </div>
          <p className="metric-title">Risk Precision (P)</p>
          <small style={{ color: "#6b7280", fontSize: "11px" }}>
            vs 72.1% Monolithic (+23.5 pts gain)
          </small>
        </article>
        <article className="metric-card">
          <div className="metric-head">
            <span className="metric-value" style={{ color: "#166534" }}>1.1%</span>
            <span className="metric-select">Table VIII</span>
          </div>
          <p className="metric-title">Hallucination Rate (H)</p>
          <small style={{ color: "#6b7280", fontSize: "11px" }}>
            92.3% relative reduction in hallucinations
          </small>
        </article>
        <article className="metric-card">
          <div className="metric-head">
            <span className="metric-value" style={{ color: "#166534" }}>145s</span>
            <span className="metric-select">Efficiency</span>
          </div>
          <p className="metric-title">50-Page Review Speed</p>
          <small style={{ color: "#6b7280", fontSize: "11px" }}>
            50x–74x faster than junior associate review
          </small>
        </article>
      </div>

      {/* Figure 2: Visual Comparison Bar Chart */}
      <article className="ma-summary-card" style={{ marginBottom: "16px" }}>
        <div className="ma-result-title">
          <div>
            <span className="card-kicker">FIGURE 2 FROM RESEARCH PAPER</span>
            <h3>Empirical Comparison Across Architectures (200 Contracts)</h3>
          </div>
        </div>
        <p style={{ fontSize: "12px", color: "#6b7280", margin: "6px 0 16px" }}>
          Benchmarked on 200 contracts (50 SEC EDGAR Exhibit 10 filings + 150
          synthetic adversarial contracts with hidden trap clauses).
        </p>

        {/* Custom Rendered SVG / CSS Visual Bar Chart */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "20px",
            padding: "16px",
            background: "#fafaf9",
            borderRadius: "8px",
            border: "1px solid #e7e5e2",
          }}
        >
          {/* Recall Column */}
          <div>
            <b style={{ fontSize: "12px", color: "#1c1917" }}>Extraction Recall</b>
            <div style={{ marginTop: "10px", display: "grid", gap: "8px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#78716c" }}>
                  <span>Monolithic LLM</span>
                  <span>68.5%</span>
                </div>
                <div style={{ height: "12px", background: "#e7e5e2", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "68.5%", height: "100%", background: "#a8a29e" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#78716c" }}>
                  <span>Standard RAG</span>
                  <span>81.2%</span>
                </div>
                <div style={{ height: "12px", background: "#e7e5e2", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "81.2%", height: "100%", background: "#78716c" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#166534", fontWeight: 600 }}>
                  <span>Axiom AI (Multi-Agent)</span>
                  <span>98.4%</span>
                </div>
                <div style={{ height: "14px", background: "#dcfce7", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "98.4%", height: "100%", background: "#16a34a" }} />
                </div>
              </div>
            </div>
          </div>

          {/* Precision Column */}
          <div>
            <b style={{ fontSize: "12px", color: "#1c1917" }}>Classification Precision</b>
            <div style={{ marginTop: "10px", display: "grid", gap: "8px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#78716c" }}>
                  <span>Monolithic LLM</span>
                  <span>72.1%</span>
                </div>
                <div style={{ height: "12px", background: "#e7e5e2", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "72.1%", height: "100%", background: "#a8a29e" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#78716c" }}>
                  <span>Standard RAG</span>
                  <span>78.4%</span>
                </div>
                <div style={{ height: "12px", background: "#e7e5e2", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "78.4%", height: "100%", background: "#78716c" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#166534", fontWeight: 600 }}>
                  <span>Axiom AI (Multi-Agent)</span>
                  <span>95.6%</span>
                </div>
                <div style={{ height: "14px", background: "#dcfce7", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "95.6%", height: "100%", background: "#16a34a" }} />
                </div>
              </div>
            </div>
          </div>

          {/* Hallucination Column */}
          <div>
            <b style={{ fontSize: "12px", color: "#1c1917" }}>Contextual Hallucination (Lower is Better)</b>
            <div style={{ marginTop: "10px", display: "grid", gap: "8px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#dc2626" }}>
                  <span>Monolithic LLM</span>
                  <span>14.2%</span>
                </div>
                <div style={{ height: "12px", background: "#fee2e2", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "85%", height: "100%", background: "#ef4444" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#dc2626" }}>
                  <span>Standard RAG</span>
                  <span>8.7%</span>
                </div>
                <div style={{ height: "12px", background: "#fee2e2", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "55%", height: "100%", background: "#f87171" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#166534", fontWeight: 600 }}>
                  <span>Axiom AI (Multi-Agent)</span>
                  <span>1.1% (Near-Zero)</span>
                </div>
                <div style={{ height: "14px", background: "#dcfce7", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: "8%", height: "100%", background: "#16a34a" }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* Case Study Section X Walkthrough */}
      <article className="ma-summary-card" style={{ marginBottom: "16px" }}>
        <div className="ma-result-title">
          <div>
            <span className="card-kicker">SECTION X CASE STUDY</span>
            <h3>{data?.case_study.name}</h3>
          </div>
          <button
            className="dark-button small-action"
            disabled={sampleLoading === "adversarial_case_study"}
            onClick={() => void loadSampleContract("adversarial_case_study")}
          >
            {sampleLoading === "adversarial_case_study" ? (
              <LoaderCircle className="spin" size={13} />
            ) : sampleLoaded === "adversarial_case_study" ? (
              <Check size={13} />
            ) : (
              <Play size={13} />
            )}
            {sampleLoaded === "adversarial_case_study"
              ? "Loaded into Vault!"
              : "Import Case Study Agreement"}
          </button>
        </div>

        <p style={{ fontSize: "12.5px", color: "#374151", margin: "8px 0 14px", lineHeight: "1.6" }}>
          <b>The Problem:</b> {data?.case_study.description}
          <br />
          <b>Why Baselines Fail:</b> Monolithic LLM reported 0 Change of Control clauses because the exact keywords were absent from Section 12.4. Standard RAG failed to retrieve Schedule B because it sat 40 pages away.
        </p>

        {/* 6-Step Multi-Hop Trace (Table IX) */}
        <div style={{ display: "grid", gap: "8px" }}>
          {data?.case_study.steps.map((s) => (
            <div
              key={s.step}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "12px",
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                padding: "10px 14px",
              }}
            >
              <span className="step-num">{s.step}</span>
              <div style={{ flex: 1, fontSize: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <b style={{ color: "#0f172a" }}>[{s.agent}] {s.action}</b>
                  <span style={{ color: "#64748b", fontSize: "11px" }}>Target: {s.target}</span>
                </div>
                <p style={{ margin: "3px 0 0", color: "#334155" }}>{s.outcome}</p>
              </div>
            </div>
          ))}
        </div>
      </article>

      {/* 1-Click Interactive Evaluation Runner */}
      <article className="ma-panel-card">
        <div className="ma-section-title">
          <div>
            <span className="card-kicker">LIVE EXPERIMENTAL EVALUATION</span>
            <h3>Run Live Benchmark on Active Case Study</h3>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              className="outline-button"
              disabled={sampleLoading === "ambiguous_hitl"}
              onClick={() => void loadSampleContract("ambiguous_hitl")}
            >
              <Zap size={14} />
              {sampleLoaded === "ambiguous_hitl" ? "Imported!" : "Load Ambiguous HITL Contract"}
            </button>
            <button
              className="dark-button"
              disabled={liveEvalLoading}
              onClick={() => void runLiveComparison()}
            >
              {liveEvalLoading ? (
                <LoaderCircle className="spin" size={14} />
              ) : (
                <Play size={14} />
              )}
              {liveEvalLoading ? "Evaluating All 3 Pipelines…" : "Run Live Comparison"}
            </button>
          </div>
        </div>

        {liveEvalResult && (
          <div style={{ marginTop: "16px", display: "grid", gap: "12px" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "14px",
              }}
            >
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", padding: "12px", borderRadius: "8px" }}>
                <b style={{ color: "#991b1b", fontSize: "12px" }}>1. Monolithic LLM Baseline</b>
                <p style={{ fontSize: "11.5px", color: "#7f1d1d", margin: "6px 0" }}>
                  <b>Recall:</b> {liveEvalResult.monolithic.recall} · <b>Precision:</b> {liveEvalResult.monolithic.precision} · <b>Hallucination:</b> {liveEvalResult.monolithic.hallucination}
                </p>
                <small style={{ color: "#991b1b", display: "block" }}>{liveEvalResult.monolithic.notes}</small>
              </div>
              <div style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: "12px", borderRadius: "8px" }}>
                <b style={{ color: "#92400e", fontSize: "12px" }}>2. Standard RAG Pipeline</b>
                <p style={{ fontSize: "11.5px", color: "#78350f", margin: "6px 0" }}>
                  <b>Recall:</b> {liveEvalResult.standardRag.recall} · <b>Precision:</b> {liveEvalResult.standardRag.precision} · <b>Hallucination:</b> {liveEvalResult.standardRag.hallucination}
                </p>
                <small style={{ color: "#92400e", display: "block" }}>{liveEvalResult.standardRag.notes}</small>
              </div>
              <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "12px", borderRadius: "8px" }}>
                <b style={{ color: "#166534", fontSize: "12px" }}>3. Axiom AI (LangGraph Multi-Agent)</b>
                <p style={{ fontSize: "11.5px", color: "#14532d", margin: "6px 0" }}>
                  <b>Recall:</b> {liveEvalResult.axiomLangGraph.recall} · <b>Precision:</b> {liveEvalResult.axiomLangGraph.precision} · <b>Hallucination:</b> {liveEvalResult.axiomLangGraph.hallucination}
                </p>
                <small style={{ color: "#166534", display: "block" }}>{liveEvalResult.axiomLangGraph.notes}</small>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "6px" }}>
              <button className="dark-button" onClick={onNavigateToDiligence}>
                Open Full Diligence Panel
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
