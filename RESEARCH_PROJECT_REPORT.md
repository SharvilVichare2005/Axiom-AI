# Axiom AI: Research Project Report & Defense Guide

**Paper Title:** *Axiom AI: A Multi-Agent LangGraph Architecture for Automated Legal Contract Analysis and M&A Risk Evaluation*  
**Authors:** Shardul Swami, **Sharvil Vichare**, Ritesh Bondre, Pratik Gurav, Veda Paralkar  
**Department:** Computer Science and Engineering (Artificial Intelligence and Machine Learning)  
**Institution:** Kolhapur Institute of Technology  

---

## 1. Executive Summary & Problem Formulation

In corporate Mergers & Acquisitions (M&A), legal teams must review thousands of contracts to identify potential liabilities and restrictive covenants that could impact deal valuation. Among the most critical are **Change of Control (CoC)** clauses.

### Why Monolithic LLMs & Standard RAG Fail:
1. **Location Uncertainty ("Lost in the Middle")**: CoC triggers are rarely filed under clear headers; they are obscured within *Assignment*, *Events of Default*, or *Miscellaneous* sections. Monolithic models suffer attention degradation on clauses buried in long documents.
2. **Definitional Indirection (The Multi-Hop Problem)**: An operative clause (`Section 12.4`) terminates upon an *"Assignment Event"*. `Section 1.2` defines *Assignment Event* as *"any transaction in Schedule B"*. `Schedule B` (40 pages later) defines the trigger as *"a transfer of >50% voting rights"*. Standard RAG fails because Section 12.4 does not contain the keywords "Change of Control".
3. **Proviso Severance**: Standard text splitters separate conditional sentences (*"Provided, however, that an internal corporate reorganization shall not constitute..."*) from their parent obligations, inverting the legal meaning.

---

## 2. System Architecture: The 4-Agent LangGraph DAG

Axiom AI models contract review as a **Stateful Directed Acyclic Graph (DAG)** mirroring the hierarchy of a real law firm:

```
                      [ PDF Contract Upload ]
                                 │
                     [ OCR & Layout Analysis ]
                                 │
                  [ Semantic Legal Text Splitter ]
                     (Heading Path + Provisos)
                                 │
                   [ Vector Store (pgvector) ]
                                 │
                                 ▼
                     ┌───────────────────────┐
                     │    Extraction Agent   │  ◄── High Recall, Low Precision
                     └───────────┬───────────┘      (Flags all candidate clauses)
                                 │ extracted_clauses
                                 ▼
                     ┌───────────────────────┐
      Recursive RAG  │       Risk Agent      │  ◄── Analytical Layer
     (xref & defs)   └───────────┬───────────┘      (Dissects Trigger, Consequence, Carve-Outs)
                                 │ risk_assessments
                                 ▼
                     ┌───────────────────────┐
        Reject /     │      Judge Agent      │  ◄── Verification Layer
       Re-evaluate   └───────┬───────────────┘      • Grounding Check (Verbatim Citation)
         (Loop)              │                      • Table IV Playbook Check
                             ├─────────────────────────────────┐
                             │ Verified (κ ≥ 0.85)             │ Ambiguity / Low Confidence (κ < 0.85)
                             ▼                                 ▼
                 ┌───────────────────────┐         ┌───────────────────────┐
                 │    Synthesis Agent    │         │  Human-in-the-Loop    │
                 └───────────┬───────────┘         │  (Attorney Dashboard) │
                             │                     └───────────┬───────────┘
                             ▼                                 │ Binding Ruling
                 [ Executive Risk Matrix ]                     ▼
                 [ Excel Export (pandas) ]         [ Resumes to Synthesis ]
```

### The Four Agents:
1. **Extraction Agent**: High-recall, low-precision investigative layer. Explicitly instructed to over-extract any clause matching CoC triggers across 6 categories: *Ownership change, Asset sale, Merger/Amalgamation, Board change, Assignment by law, and Upstream change*.
2. **Risk Agent**: Formulates finding tuple $f = (c, t, q, s, e)$ (*clause span, trigger, consequence, severity, evidence*). Executes **Recursive Multi-Hop Definition Lookup** to assemble the complete conditional chain.
3. **Judge Agent**: Compares findings against the **Legal Playbook (Table IV)**.
   - **Grounding check**: Requires verbatim quotes to eliminate hallucinations ($H \to 1.1\%$).
   - **Confidence calculation ($\kappa$)**: If $\kappa < 0.85$ (e.g. *"material change in operational control"*), halts execution and escalates to the HITL queue.
4. **Synthesis Agent**: Aggregates verified findings into an Executive Summary, Risk Matrix, Required Consents Schedule, and Transaction Obligations. Generates native multi-sheet Excel files via **pandas**.

---

## 3. Mathematical Formulation & Metrics

Given contract $D = (d_1, \dots, d_n)$ and gold standard $G$:
1. **Extraction Recall ($R$)**:
   $$R = \frac{|\{c \in G\} \cap \{c \in F\}|}{|G|}$$
2. **Classification Precision ($P$)**:
   $$P = \frac{|\{f \in F : s_f = s_{g(f)}\}|}{|F|}$$
3. **Contextual Hallucination Rate ($H$)**:
   $$H = \frac{|\{f \in F : \nexists d_i \in D \text{ supporting } f\}|}{|F|}$$
4. **Token Complexity Model ($T_\text{total}$)**:
   $$T_\text{total} \approx T_\text{ext} + N(1 + \rho)(T_\text{risk} + T_\text{judge}) + T_\text{syn}$$

---

## 4. Empirical Evaluation Results (200 Contracts)

Evaluated across **50 SEC EDGAR Exhibit 10 contracts** and **150 synthetic adversarial contracts**:

| System Architecture | Extraction Recall ($R$) | Risk Precision ($P$) | Hallucination Rate ($H$) | First-Pass Speed |
|---|---|---|---|---|
| **Monolithic LLM (Zero-shot)** | 68.5% | 72.1% | 14.2% | 42s (misses buried terms) |
| **Standard RAG Pipeline** | 81.2% | 78.4% | 8.7% | 68s (misses multi-hop) |
| **Axiom AI (LangGraph Multi-Agent)** | **98.4%** | **95.6%** | **1.1%** | **145s (Complete & Grounded)** |

### Relative Improvements:
- **Recall Gain**: $+29.9$ percentage points vs. Monolithic LLM; $+17.2$ points vs. Standard RAG.
- **Precision Gain**: $+23.5$ percentage points vs. Monolithic LLM; $+17.2$ points vs. Standard RAG.
- **Hallucination Reduction**: **$-92.3\%$** relative reduction ($14.2\% \to 1.1\%$).
- **Efficiency**: 50-fold to 74-fold speedup compared to a junior associate review (145s vs 2–3 hours).

---

## 5. Live Demonstration Guide for Lab & Project Defense

When presenting this project to your college evaluators / examiners:

### Step 1: Open the Application
- Open `http://127.0.0.1:5173/` in the browser.
- Point out the active status: **Ollama Online & Ready** running local instruction models with **zero cloud data leakage**.

### Step 2: Show the Research Benchmark Tab
- Click **Research Benchmark** in the sidebar.
- Show the evaluators **Figure 2 from your paper**: the comparative bar chart demonstrating $98.4\%$ recall and $1.1\%$ hallucination.
- Click **"Run Live Comparison"** to demonstrate live evaluation across all 3 architectures.

### Step 3: Run the Section X Case Study (Nested Definitions)
- Click **"Import Case Study Agreement"** (loads the Section 12.4 $\to$ Section 1.2 $\to$ Schedule B contract into Vault).
- Go to **M&A Agents**, select the agreement, choose **Buyer perspective**, and click **Execute LangGraph Diligence**.
- Show the **Recursive Definition Resolution Chain** card showing all 6 steps traced in real time!

### Step 4: Demonstrate the Human-in-the-Loop (HITL) Gate
- Click **"Load Ambiguous HITL Contract"** (Section 5.2 - *"material change in operational control"*).
- Execute Diligence: the Judge Agent detects $\kappa < 0.85$ and **suspends the graph**.
- Demonstrate the **Attorney Determination Panel**: select *High Severity*, write counsel notes, click **Confirm Finding**, and show the graph resuming straight to synthesis.

### Step 5: Export to Excel Workpapers
- Click **Export Matrix to Excel (.xlsx)**.
- Open the downloaded spreadsheet to show the multi-sheet structure generated by **pandas**: *Executive Summary, Risk Matrix, Required Consents, Contractual Obligations, and Benchmark Metrics*.
