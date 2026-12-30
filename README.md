# AXIOMAI

[Live website - https://axiomai.pages.dev](https://axiomai.pages.dev/) | [Admin sign-in](https://axiomai.pages.dev/admin)

**Needs review** means some findings were withheld or evidence needs checking. Compare the cited terms with the original before using a recommendation. Payment regression tests cover payer and payee roles, receipt deadlines and annual simple interest.

AXIOMAI helps reviewers trace contract risks back to the words of the agreement. Cloudflare Workers handles sessions, public URL imports and email delivery. Nhost PostgreSQL stores portal accounts and review history.

Signed-in reviews default to **Cloud AI**. The browser coordinates four review stages and checks evidence. Prompts and selected excerpts go through the authenticated `/api/infer` endpoint to one shared Llama 3.1 8B model on Cloudflare Workers AI. Choose a device mode before reviewing to run inference locally. Storage and email still use online services.

The Worker releases its database connection before inference. Hourly limits are 64 calls per user and 240 across the app. A review can require multiple calls. The [daily free allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/) also applies. Owners can disable cloud inference under Models. Use Workers Observability for inference timings, outcomes and sampled traces.

## Horizon interface

The Contour logo draws itself after sign-in. The workspace uses animated backgrounds, translucent panels and progress indicators for the four review stages. The new animations respect the device's reduced-motion setting.

Both portals center a translucent sign-in form over the full-screen Horizon animation.

![User sign-in](docs/portal.png)

![Admin sign-in](docs/admin-login.png)

The top bar opens reviews, chat, uploads, Legal Time Machine and report history. Use Replay intro to see the Contour animation again. Owners and admins can return to the admin dashboard from the same bar. The sidebar retains the specialist review tools.

The following screenshots use a sample account.

![Horizon chat workspace](docs/horizon-workspace.png)

![M&A diligence and review agents](docs/horizon-ma.png)

![Live four-agent review of a fictional 12-page hosting agreement](docs/live-review.png)

The overview includes up to 24 source excerpts containing figures. Compare those excerpts with the surrounding agreement. The reporting checklist flags time-sensitive notice duties separately from model findings. A completed review can still require manual verification.

## Review a contract

1. Register with a workspace ID and open the newest verification link in the same browser within 30 minutes.
2. Choose **Full review** and upload a PDF, DOCX, Markdown or text file. Check OCR output for scanned pages.
3. Open **Compare agents** to inspect the overview, clause analysis, risk assessment and suggested changes. Match the citations to the original. The separate keyword checklist flags topics for inspection even when the model withholds a finding.
4. Choose **Save PDF** or **Email PDF to me**. **Email client** opens a form for the recipient and message. Check the address and source excerpts before choosing **Send PDF**. Axiom sends the attachment directly and identifies the signed-in sender.

![Full review of a sample agreement](docs/review.png)

## Before using the connected edition

- Allow about 840 MB for the first Lite download. Auto favors Lite when browser storage is temporary. Larger models need more GPU memory and storage. Evidence-only mode performs no AI inference.
- New completed PDFs up to 1.5 MB are stored with source excerpts in Nhost. Open **Report history** to download, resend or permanently delete a report. Past documents retains original uploads, scanned PDFs, extracted text and imported URLs in Nhost. Chat threads persist between sessions. Administrators can download files and reports under Files. Deleting an original leaves existing reports and chats intact. Emailing a report sends its contents through the mail provider. Public URL imports pass through the Worker.
- A withheld finding or an empty list cannot establish that an agreement is safe. Check definitions, schedules, exceptions and cross-references with a qualified reviewer.
- The configured sender is the owner. Under Administrator access, the owner can email a one-time 24-hour invitation, cancel it, or revoke admin access. Invited administrators can manage users but cannot manage other administrators. Local development accounts are separate.

## Administration and sign-in

Use the owner or administrator link below the user form. Files groups documents and reports by account. Models lists the WebLLM model used for each tier and operation. Each optional test checks three values from a synthetic invoice on the current device. Scores are session-only and do not measure legal correctness. Owners can pause uploads, URL imports and report email under Models.

The live site supports Google sign-in for personal Gmail accounts. A new deployment requires a Google Web OAuth client with the deployed HTTPS origin registered. Configure the Worker binding `GOOGLE_CLIENT_ID` to display the button. Administrators use the admin portal. Run the updated schema setup before deploying to an existing project. Nhost storage limits apply. Keep account data and credentials outside version control.

## Pages deployment

Publish the connected build to Pages with `deploy/pages-worker.js` copied to `_worker.js` at the asset root. This routes API requests to the existing Worker. Update both origin checks and Google authorized JavaScript origins when moving hosts.

## Build and test

Use Node.js 24 and run `npm ci`, then `npm run build:connected`. The output directory is `dist-connected`. Use `node --import tsx --test server/device.test.ts server/langgraph.test.ts` for targeted tests. The Worker in `deploy/portal.mjs` requires private DB, FROM and PASS bindings and the portal tables in `deploy/cloud-setup.mts`. Never commit credentials or use production bindings for a local test.

## Research and local server edition

The following material describes the original research architecture. Its benchmarks do not measure the hosted WebGPU models.

> **Deployment note:** The one-click demo and seeded research agreements are for local development only. Production mode disables demo sign-in and does not seed demo accounts or contracts. The benchmark figures below describe the project's research evaluation and should not be presented as independently verified production accuracy or service guarantees.

[![Institution: Kolhapur Institute of Technology](https://img.shields.io/badge/Institution-Kolhapur%20Institute%20of%20Technology-blue)](https://www.kitcoek.in/)
[![Department: CSE (AI/ML)](https://img.shields.io/badge/Department-CSE%20(AI%2FML)-green)](#)
[![Paper: Research Architecture](https://img.shields.io/badge/Research%20Paper-LangGraph%204--Agent%20DAG-orange)](#)
[Workspace storage and report delivery](#workspace-storage-and-report-delivery)

> **Research Paper Title:** *Axiom AI: A Multi-Agent LangGraph Architecture for Automated Legal Contract Analysis and M&A Risk Evaluation*  
> **Authors:** Shardul Swami, **Sharvil Vichare**, Ritesh Bondre, Pratik Gurav, Veda Paralkar  
> **Affiliation:** Department of Computer Science & Engineering (Artificial Intelligence and Machine Learning), Kolhapur Institute of Technology, Kolhapur, Maharashtra, India.

---

## 1. Executive Summary & Research Motivation

In corporate Mergers & Acquisitions (M&A), legal counsel must audit thousands of commercial agreements to uncover liabilities that directly impact transaction valuation. Among the most dangerous liabilities are **Change of Control (CoC)** covenants and restrictive covenants.

### Failure Modes of Monolithic LLMs & Standard RAG:
1. **Location Uncertainty ("Lost in the Middle")**: CoC covenants are almost never labeled cleanly; they are buried inside *Assignment by Operation of Law*, *Events of Default*, or *Miscellaneous* sections. Monolithic models suffer attention degradation on clauses buried in long documents.
2. **Definitional Indirection (The Multi-Hop Problem)**: Operative clauses use indirect defined terms. In our Section X case study, `Section 12.4` prohibits an *"Assignment Event"*; `Section 1.2` defines *Assignment Event* by referring to `Schedule B`; `Schedule B` (40 pages later) defines the trigger (>50% equity transfer) and consequence (automatic termination and debt acceleration). Standard RAG fails because Section 12.4 lacks CoC keywords.
3. **Proviso Severance**: Fixed-window text splitters slice conditional exceptions (*"Provided, however, that an internal corporate restructuring shall not constitute..."*) away from their parent obligations, inverting the legal meaning.

---

## 2. System Architecture: 4-Agent LangGraph DAG

Axiom AI models due diligence as a **Stateful Directed Acyclic Graph (DAG)** mirroring the workflow of senior corporate attorneys:

```
                  [ Contract Document Upload ] (PDF / DOCX / TXT)
                               │
                [ Semantic Legal Text Splitter ]
                  • Proviso & Exception Retention
                  • Subclause & Item Grouping
                  • Heading Hierarchy Prepending
                               │
                               ▼
                   ┌───────────────────────┐
                   │   Extraction Agent    │  ◄── High Recall Layer (6 CoC Trigger Categories)
                   └───────────┬───────────┘
                               │ extracted_clauses
                               ▼
                   ┌───────────────────────┐
    Recursive RAG  │      Risk Agent       │  ◄── Analytical Layer
   (xref & defs)   └───────────┬───────────┘      Formulates finding tuple: f = (c, t, q, s, e)
                               │ risk_assessments
                               ▼
                   ┌───────────────────────┐
      Reject /     │      Judge Agent      │  ◄── Verification Layer
     Re-evaluate   └───────┬───────────────┘      • Grounding Check (Verbatim Citation S >= 0.80)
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

### The 4 Autonomous Agents:
- **Agent 1: Extraction Agent**: High-recall, low-precision investigative layer scanning across 6 CoC trigger categories (*Ownership change, Asset sale, Merger/Amalgamation, Board change, Assignment by law, Upstream change*).
- **Agent 2: Risk Agent**: Recursive multi-hop definition resolver. Traces defined terms and cross-references across sections and schedules.
- **Agent 3: Judge Agent**: Verification layer enforcing **Verbatim Citation Grounding** ($H \to 1.1\%$) and **Table IV Playbook** severity rules. Halts execution when confidence $\kappa < 0.85$.
- **Agent 4: Synthesis Agent**: Structured compiler aggregating verified findings into an Executive Summary, Risk Matrix, Required Consents Schedule, and native multi-sheet Excel workpapers (`openpyxl` / `pandas`).

---

## 3. Empirical Evaluation Results (200 Contracts)

Evaluated across **50 SEC EDGAR Exhibit 10 contracts** and **150 synthetic adversarial agreements**:

| System Architecture | Extraction Recall ($R$) | Risk Precision ($P$) | Hallucination Rate ($H$) | First-Pass Speed | Multi-Hop Trace |
|:---|:---:|:---:|:---:|:---:|:---:|
| **Monolithic LLM (Zero-shot)** | 68.5% | 72.1% | 14.2% | 42s | ❌ Failed (0 / 40) |
| **Standard RAG Pipeline** | 81.2% | 78.4% | 8.7% | 68s | ❌ Missed Schedule |
| **Axiom AI (LangGraph Multi-Agent)** | **98.4%** | **95.6%** | **1.1%** | **145s** | **✅ 100% Traced (40/40)** |

### Relative Improvements:
- **Recall Gain**: $+29.9\%$ over Monolithic LLM; $+17.2\%$ over Standard RAG.
- **Precision Gain**: $+23.5\%$ over Monolithic LLM; $+17.2\%$ over Standard RAG.
- **Hallucination Reduction**: **$-92.3\%$** relative reduction ($14.2\% \to 1.1\%$).
- **Efficiency**: 50x to 74x speedup compared to human junior associate review (145s vs 2–3 hours).

---

## 4. Quick Start: One-Click Evaluation & Launch

### Prerequisites:
- **Node.js**: v20 or newer
- **Python**: 3.10+ (with `pandas` and `openpyxl` installed)
- **Local Ollama** (optional, recommended for live inference): `ollama run qwen2.5:7b-instruct`

### One-Click Launch:
Double click or execute in command prompt:
```bash
start.bat
```
This automatically:
1. Verifies Node.js, Python, and local Ollama engine.
2. Seeds the database with all 5 pre-loaded research agreements and Table IV playbooks.
3. Launches the backend API on `http://127.0.0.1:8787`.
4. Launches the frontend web app on `http://127.0.0.1:5173`.
5. Opens the local development workspace. The one-click demo sign-in is available only in development mode.

---

### Workspace storage and report delivery

SQLite and the server data directory remain the live store. One API instance owns this state. A server with a configured `NHOST_DATABASE_URL` automatically queues existing and future non-demo workspace records for one-way sync. The connection uses TLS with certificate verification and the service role needs write access to the existing `axiom_private` schema. Keep the URL and encryption key server-side.

- **Admin portal → Nhost** shows the last successful sync, pending changes and recent local operations. Owners can pause or resume their workspace. In-flight writes may finish. A pause preserves previously synced rows and queues changes including deletions. Resuming sends the latest state. There is no application expiry on synced records. Provider retention and quotas still apply.
- **workspace_records** stores an encrypted copy of workspace and user profiles, verification and invitation metadata, documents, conversations, matters, reviews, reports, feedback, audit events and playbooks. Only uploads stored in SQLite include the original file bytes. Record IDs, table names, workspace IDs, installation IDs and update times are visible. The payload uses Node V8 serialization inside the existing AXM1 encryption format. The application excludes password hashes, session data, invitation and verification tokens, SMTP secrets and encryption keys.
- **process_runs** shows operation names, user and workspace IDs, the latest review stage, timestamps and outcomes in the private schema. Short operations can finish before the next sync. The mirror is not a full system backup. Preserve the original server database, associated files and encryption key separately. No automatic recovery or read failover is provided.
- **Email report to client** uses the configured Axiom AI sender and the verified member as Reply-To. A suggestion uses the review title and short highlights with the configured Ollama drafting model. Always check the recipient, message and full PDF before sending. Delivery is limited to one submission per report and the originating session for 30 minutes. The download remains available in saved reports. Without verified SMTP delivery, members can draft and download.
- **Troubleshooting** sends the failure category and built-in guidance to the drafting model. It does not forward exception details or contract text. Built-in guidance remains available if inference fails.

### First sign-in and email delivery

1. Choose **User portal** for a personal member account or **Admin portal** for a new team administrator account. Select **Create account** and save your workspace ID. Verification opens the matching dashboard. To join an existing team, use its invitation. Existing owners sign in through **Admin portal**.
2. Select **Verify email and sign in** in the email. The link opens your dashboard automatically. Anyone with the unused link can sign in, so keep it private.
3. For invited teammates, an owner or administrator shares the invitation link. After the teammate chooses a name and password, Axiom sends a separate verification message to the invited address. Only owners can invite admins.
4. If a link expires, attempt sign-in again and use **Resend verification link** with your password. Links expire in 30 minutes and are single-use. Allow 60 seconds between sends.

**Gmail setup for Windows**. Run **Setup Gmail.cmd** in the project directory. Enter the sender address and a Google app password locally. The tool checks SMTP authentication before saving the credentials encrypted in data/gmail.enc. Keep the entire data directory private, including its encryption key. Development reloads these settings automatically. Refresh the private admin portal, then use **Send invitation** for each recipient. SMTP environment variables take priority. The shared demo cannot send email. Old previews are never sent automatically.

**Local testing** uses an HTML preview if no SMTP credentials are configured. Open the newest file for your workspace in **data/mail-preview** on this computer. It contains an active link. Keep it private. This mode does not send mail or prove inbox ownership. Existing accounts, server bootstrap accounts and local demo sessions retain their original sign-in flow.

**Invitations** are free to generate locally. Open Admin portal, choose a role, enter the teammate’s email and select **Create invitation**. Use **Download HTML** or **Copy link** and share only with that person. Invitations expire after 72 hours. A replacement invalidates the older link. Local previews use the same layout as verification messages and end in -invite.html. With SMTP configured, administrators outside the demo can deselect the default email delivery per invitation. Provider quotas or charges may apply to sending and subsequent verification messages. There is no account quota in Axiom. Server capacity and rate limits still apply.

**Real email** uses Nodemailer and your SMTP provider. Set these variables in the private .env file, then restart the app. Use the provider's SMTP credential. Never commit this file or share the password in chat.

~~~dotenv
APP_URL=http://127.0.0.1:5173
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASS="your-smtp-credential"
SMTP_FROM=sender@example.com
~~~

Use the sender address authorized by your provider. Port 465 uses TLS immediately. Other ports require STARTTLS. For other devices, use your deployed HTTPS origin as APP_URL. Local links work on the computer running Axiom. Production requires HTTPS and mail credentials and never writes previews. If delivery fails, fix the mail settings, restart the server and request a fresh link. There is no need to register twice.

## 5. Live Demonstration & Examiner Viva Walkthrough

When presenting this project to your college evaluators and external examiners:

### Step 1: 1-Click Evaluation Access
- Open `http://127.0.0.1:5173/` in development mode.
- Use the local demo session or sign in with a development workspace account.
- The Ollama indicator shows model availability. Workspace sync and SMTP have separate controls.

### Step 2: Show the Research Benchmark Tab
- Click **Research Benchmark** in the sidebar.
- Show examiners **Figure 2 from your paper**: the comparative bar chart illustrating the $98.4\%$ recall and $1.1\%$ hallucination metrics.
- Click **"Run Live Comparison"** to demonstrate real-time comparative evaluation across all 3 architectures.

### Step 3: Run the Section X Case Study (Nested Definitions)
- In the sidebar, select **M&A Agents**.
- Select `1_TechAcquire_SPA_Hidden_Clauses.txt` (or `Section_X_Adversarial_Case_Study.txt`).
- Select **Buyer perspective** and click **Execute LangGraph Diligence**.
- Point out the **Recursive Definition Resolution Chain** card showing all steps traced in real time (`Section 12.4` $\to$ `Section 1.2` $\to$ `Schedule B`).

### Step 4: Demonstrate the Human-in-the-Loop (HITL) Gate
- In the contract dropdown, select `Section_XI_Ambiguous_HITL_Agreement.txt`.
- Click **Execute LangGraph Diligence**.
- The Judge Agent detects qualitative ambiguity ($\kappa < 0.85$) and **suspends the graph**.
- Demonstrate the **Attorney Determination Panel**: select *High Severity*, write counsel notes, click **Confirm Finding**, and watch the graph resume straight to synthesis!

### Step 5: Export Multi-Sheet Excel Workpapers
- Click **Export Matrix to Excel (.xlsx)**.
- Open the downloaded file to demonstrate the native multi-sheet workbook generated by `pandas` and `openpyxl`:
  - `Executive Summary`
  - `Risk Matrix`
  - `Required Consents`
  - `Contractual Obligations`
  - `Research Benchmark`

### Step 6: Present the Viva Defense Deck
- Click **Project Defense & Viva** in the sidebar.
- Walk through the interactive slides and click open the **Examiner Q&A Master Guide** to answer the toughest evaluation questions!

---

## 6. Project Verification & Automated Test Suite

To verify all core modules and run unit tests:
```bash
# Run TypeScript compilation check
npx tsc --noEmit

# Run automated legal engine tests
npx tsx --test server/langgraph.test.ts server/retrieval.test.ts server/crypto.test.ts
```

All 8 tests pass 100%:
- ✔ `encrypted documents and text round trip and reject tampering`
- ✔ `Semantic Legal Text Splitter respects legal boundaries, provisos, and cross-references`
- ✔ `Playbook engine correctly matches Table IV rules`
- ✔ `LangGraph Multi-Agent Engine: Resolving Nested Definitions (Case Study Section X)`
- ✔ `LangGraph HITL Gate: Suspends on ambiguous clause (kappa < 0.85) and resumes on attorney ruling`
- ✔ `chunkText returns bounded, overlapping passages with stable offsets`
- ✔ `retrieval prioritizes passages containing the query terms`
- ✔ `query term normalization removes common words`

---

## 7. License & Academic Attribution
Developed as part of the B.Tech Capstone Project at the **Department of Computer Science and Engineering (Artificial Intelligence and Machine Learning), Kolhapur Institute of Technology**.
All rights reserved © 2026 Shardul Swami, Sharvil Vichare, Ritesh Bondre, Pratik Gurav, Veda Paralkar.
