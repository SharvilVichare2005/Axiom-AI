import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  getSampleAdversarialContract,
  getSampleAmbiguousHitlContract,
} from "./benchmark.js";
import { loadConfig } from "./config.js";
import { encryptBytes, encryptText } from "./crypto.js";
import { DEFAULT_PLAYBOOK_RULES } from "./legal-playbook.js";

export async function seedResearchData(dbInstance?: Database.Database) {
  const config = loadConfig();
  const dbPath = path.resolve(config.DATABASE_PATH);
  await mkdir(path.dirname(dbPath), { recursive: true });
  const db =
    dbInstance ||
    new Database(dbPath, {
      fileMustExist: false,
      timeout: 10000,
    });
  db.pragma("journal_mode = WAL");

  const now = new Date().toISOString();

  // Never add preview data or identities to a registered workspace.
  const ws = db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO workspaces(name,slug,created_at) VALUES(?,?,?)")
      .run("Axiom Preview", "axiom-preview", now);
    const workspace = db.prepare("SELECT id FROM workspaces WHERE slug='axiom-preview'").get() as { id: number };
    const existing = db.prepare("SELECT 1 FROM users WHERE workspace_id=? AND password_hash='!preview'").get(workspace.id);
    if (!existing) {
      if (db.prepare("SELECT 1 FROM users WHERE workspace_id=?").get(workspace.id)) return;
      const add = db.prepare(
        "INSERT INTO users(workspace_id,email,display_name,password_hash,role,created_at) VALUES(?,?,?,'!preview',?,?)",
      );
      add.run(workspace.id, "owner@example.test", "Demo Owner", "owner", now);
      add.run(workspace.id, "member@example.test", "Demo Member", "member", now);
    }
    return workspace;
  }).immediate();
  if (!ws) return;
  const user = db.prepare("SELECT id FROM users WHERE workspace_id=? AND role='owner' AND password_hash='!preview'")
    .get(ws.id) as { id: number };

  // 3. Ensure Table IV Playbook is seeded
  const existingPlaybook = db
    .prepare("SELECT workspace_id FROM legal_playbooks WHERE workspace_id=?")
    .get(ws.id);
  if (!existingPlaybook) {
    db.prepare(
      "INSERT INTO legal_playbooks(workspace_id, rules_json, updated_at) VALUES(?,?,?)",
    ).run(ws.id, JSON.stringify(DEFAULT_PLAYBOOK_RULES), now);
  }

  // 4. Seed Research Paper Benchmark Contracts
  const uploadDir = path.resolve(config.UPLOAD_DIR);
  await mkdir(uploadDir, { recursive: true });

  const contractsToSeed: {
    name: string;
    description: string;
    getText: () => Promise<string> | string;
  }[] = [
    {
      name: "1_TechAcquire_SPA_Hidden_Clauses.txt",
      description: "Section X Case Study: Share Purchase Agreement with Section 12.4 cross-referencing Section 1.2 Assignment Event and Schedule B Key Customer Contracts.",
      getText: async () => {
        try {
          return await readFile(
            path.join(process.cwd(), "test-documents", "1_TechAcquire_SPA_Hidden_Clauses.txt"),
            "utf-8",
          );
        } catch {
          return getSampleAdversarialContract();
        }
      },
    },
    {
      name: "2_GreenField_Merger_Hidden_Clauses.txt",
      description: "Section VI.A Traps: Greenfield Merger Agreement containing hidden debt acceleration and change of control cross-default covenants.",
      getText: async () => {
        try {
          return await readFile(
            path.join(process.cwd(), "test-documents", "2_GreenField_Merger_Hidden_Clauses.txt"),
            "utf-8",
          );
        } catch {
          return getSampleAmbiguousHitlContract();
        }
      },
    },
    {
      name: "3_Clean_Asset_Purchase_Agreement.txt",
      description: "Section VIII Negative Control: Well-drafted clean Asset Purchase Agreement without hidden CoC traps or onerous restrictions.",
      getText: async () => {
        try {
          return await readFile(
            path.join(process.cwd(), "test-documents", "3_Clean_Asset_Purchase_Agreement.txt"),
            "utf-8",
          );
        } catch {
          return "CLEAN ASSET PURCHASE AGREEMENT\n\nSection 1. Definitions\nSection 2. Purchase and Sale\nSection 3. Closing\nNo change of control restrictions apply.";
        }
      },
    },
    {
      name: "Section_X_Adversarial_Case_Study.txt",
      description: "Synthetic Benchmark: Definitional indirection across Section 12.4 -> Section 1.2 -> Schedule B with strict carve-outs.",
      getText: () => getSampleAdversarialContract(),
    },
    {
      name: "Section_XI_Ambiguous_HITL_Agreement.txt",
      description: "Confidence-Gated HITL Contract: Section 5.2 contains undefined standard 'material change in operational control' triggering kappa < 0.85 interrupt.",
      getText: () => getSampleAmbiguousHitlContract(),
    },
  ];

  let primaryDocId = 0;

  for (const c of contractsToSeed) {
    const existing = db
      .prepare("SELECT id FROM documents WHERE workspace_id=? AND name=?")
      .get(ws.id, c.name) as { id: number } | undefined;

    if (!existing) {
      const text = await c.getText();
      const stored = randomUUID() + ".axm";
      const encryptedBytes = await encryptBytes(Buffer.from(text, "utf8"));
      await writeFile(path.join(uploadDir, stored), encryptedBytes);

      const encryptedText = await encryptText(text);
      const res = db
        .prepare(
          "INSERT INTO documents(workspace_id, owner_id, name, stored_name, mime, size, extracted_text, created_at) VALUES(?,?,?,?,?,?,?,?)",
        )
        .run(
          ws.id,
          user.id,
          c.name,
          stored,
          "text/plain",
          Buffer.byteLength(text, "utf8"),
          encryptedText,
          now,
        );
      if (c.name === "Section_X_Adversarial_Case_Study.txt") {
        primaryDocId = Number(res.lastInsertRowid);
      }
    } else {
      if (c.name === "Section_X_Adversarial_Case_Study.txt") {
        primaryDocId = existing.id;
      }
    }
  }

  // 5. Pre-seed a completed LangGraph run for primary contract so initial state is populated
  const existingRun = db
    .prepare("SELECT id FROM ma_graph_runs WHERE workspace_id=? LIMIT 1")
    .get(ws.id);

  if (!existingRun) {
    const runId = randomUUID();
    const seededState = {
      contract_id: runId,
      document_name: "Section_X_Adversarial_Case_Study.txt",
      perspective: "buyer",
      status: "completed",
      hitl_queue: [],
      extracted_clauses: [
        {
          id: "seed_c1",
          clause_label: "Section 12.4 (Assignment and Change of Control)",
          heading_path: "ARTICLE XII > Section 12.4",
          page_number: 8,
          verbatim_text:
            "Section 12.4 Assignment and Change of Control. Neither party may assign this Agreement without prior written consent, provided that any Assignment Event shall constitute an immediate termination event under Schedule B.",
          category: "Assignment by operation of law",
          extracted_at: now,
        },
        {
          id: "seed_c2",
          clause_label: "Section 1.2 (Definitions - Assignment Event)",
          heading_path: "ARTICLE I > Section 1.2",
          page_number: 2,
          verbatim_text:
            "Section 1.2 'Assignment Event' means any corporate transaction or series of related transactions described in Schedule B (Key Customer Contracts & Restricted Changes).",
          category: "Ownership change / M&A",
          extracted_at: now,
        },
        {
          id: "seed_c3",
          clause_label: "Schedule B (Key Customer Contracts & Restricted Changes)",
          heading_path: "SCHEDULES > Schedule B",
          page_number: 14,
          verbatim_text:
            "Schedule B Restricted Changes. A Change of Control occurs if any person or entity acquires more than fifty percent (50%) of the voting securities or economic control, triggering automatic termination and debt acceleration within 30 days.",
          category: "Debt acceleration",
          extracted_at: now,
        },
      ],
      risk_assessments: [
        {
          id: "seed_r1",
          extracted_clause_id: "seed_c1",
          clause_label: "Section 12.4 -> Section 1.2 -> Schedule B",
          heading_path: "ARTICLE XII > Section 12.4",
          page_number: 8,
          trigger:
            "Acquisition of >50% voting securities or economic control (Assignment Event via Schedule B)",
          consequence:
            "Automatic termination of customer agreement and acceleration of outstanding debt",
          conditions:
            "Triggered upon closing without prior written consent of counterparty",
          severity: "Critical",
          verbatim_quote:
            "A Change of Control occurs if any person or entity acquires more than fifty percent (50%) of the voting securities... triggering automatic termination and debt acceleration.",
          evidence_citation:
            "Section 12.4 (Assignment) -> Section 1.2 (Assignment Event) -> Schedule B (Restricted Changes)",
          confidence_score: 0.96,
          nested_trace: [
            {
              step: 1,
              agent: "Risk Agent",
              action: "Extract Operative Clause",
              target: "Section 12.4",
              found_excerpt: "Neither party may assign this Agreement without prior written consent, provided that any Assignment Event shall constitute an immediate termination event...",
            },
            {
              step: 2,
              agent: "Risk Agent",
              action: "Detect Cross-Reference",
              target: "Section 1.2",
              found_excerpt: "Identified defined term 'Assignment Event' referenced in operative clause.",
            },
            {
              step: 3,
              agent: "Risk Agent",
              action: "Resolve First-Hop Definition",
              target: "Section 1.2",
              found_excerpt: "'Assignment Event' means any corporate transaction or series of related transactions described in Schedule B.",
            },
            {
              step: 4,
              agent: "Risk Agent",
              action: "Resolve Second-Hop Schedule",
              target: "Schedule B",
              found_excerpt: "Located Schedule B: 'A Change of Control occurs if any person or entity acquires >50% voting securities...'",
            },
            {
              step: 5,
              agent: "Judge Agent",
              action: "Grounding & Playbook Verification",
              target: "Table IV Rule 'Automatic Termination' & 'Debt Acceleration'",
              found_excerpt: "Verbatim citation grounded in contract. Severity verified as Critical (Table IV). Confidence kappa = 0.96 >= 0.85.",
            },
            {
              step: 6,
              agent: "Synthesis Agent",
              action: "Structured Matrix Compilation",
              target: "M&A Due Diligence Workpaper",
              found_excerpt: "Synthesized finding into Executive Risk Matrix and Required Consents Schedule.",
            },
          ],
        },
      ],
      judge_verdicts: [
        {
          id: "seed_j1",
          risk_assessment_id: "seed_r1",
          is_hallucination: false,
          is_grounded: true,
          grounding_similarity: 0.98,
          confidence_score: 0.96,
          playbook_rule_matched: "rule_auto_term",
          assigned_severity: "Critical",
          requires_hitl: false,
          reasoning:
            "Operative Section 12.4 is directly grounded in Schedule B via Section 1.2. Triggers automatic termination and debt acceleration, matching Table IV Critical rule.",
          reviewed_at: now,
        },
      ],
      report: {
        executive_summary:
          "High-risk Change of Control liability detected via 3-hop definitional indirection. Operative Section 12.4 restricts 'Assignment Events', which Section 1.2 defines through Schedule B as any acquisition exceeding 50% voting equity. Closing this transaction without counterparty consent will trigger immediate automatic contract termination and mandatory debt acceleration within 30 days.",
        total_clauses_extracted: 3,
        verified_risks_count: 1,
        critical_count: 1,
        high_count: 0,
        medium_count: 0,
        low_count: 0,
        risk_matrix: [
          {
            id: "seed_finding_1",
            clause_label: "Section 12.4 (Assignment and Change of Control)",
            heading_path: "ARTICLE XII > Section 12.4 -> Schedule B",
            page_number: 8,
            trigger: "Acquisition of >50% voting equity or economic control",
            consequence: "Immediate contract termination and debt acceleration",
            conditions: "Closing without prior written counterparty consent",
            severity: "Critical",
            evidence_citation:
              "Section 12.4 cross-references Section 1.2 ('Assignment Event') which binds to Schedule B (Restricted Changes)",
            confidence_score: 0.96,
            verification_source: "Judge Agent (Verbatim Grounded & Table IV Match)",
            attorney_notes: "Requires mandatory pre-closing waiver from counterparty to avoid commercial contract cancellation.",
            nested_trace: [
              {
                step: 1,
                agent: "Risk Agent",
                action: "Extract Operative Clause",
                target: "Section 12.4",
                found_excerpt: "Operative clause prohibits unconsented Assignment Events.",
              },
              {
                step: 2,
                agent: "Risk Agent",
                action: "Resolve Definition",
                target: "Section 1.2",
                found_excerpt: "Definition directs to Schedule B.",
              },
              {
                step: 3,
                agent: "Risk Agent",
                action: "Inspect Schedule",
                target: "Schedule B",
                found_excerpt: "Defines >50% acquisition trigger with automatic termination and acceleration.",
              },
              {
                step: 4,
                agent: "Judge Agent",
                action: "Grounding Verification",
                target: "Table IV Playbook",
                found_excerpt: "Verified against Table IV rules: Severity Critical, kappa = 0.96.",
              },
            ],
          },
        ],
        required_consents: [
          {
            counterparty_clause: "Section 12.4 / Schedule B",
            requirement: "Written consent required prior to change of ownership / >50% acquisition",
            deadline_or_notice: "Prior to Closing",
            page: 8,
          },
        ],
        contractual_obligations: [
          {
            clause: "Schedule B",
            responsible_party: "Target Company / Buyer",
            action_required: "Pay or refinance accelerated debt if consent is not granted within 30 days",
            timing: "30 days post-closing",
          },
        ],
        generated_at: now,
      },
      step_logs: [
        {
          timestamp: now,
          agent: "Extraction Agent",
          action: "High-Recall Clause Scanning",
          details: "Extracted 3 candidate clauses covering assignment, definition, and schedule triggers.",
        },
        {
          timestamp: now,
          agent: "Risk Agent",
          action: "Recursive Multi-Hop Resolution",
          details: "Traced 3-hop chain: Section 12.4 -> Section 1.2 -> Schedule B. Assembled trigger and consequence tuple.",
        },
        {
          timestamp: now,
          agent: "Judge Agent",
          action: "Verbatim Grounding & Playbook Verification",
          details: "Verified verbatim quotes against text. Grounding score 0.98. Matched Table IV 'Automatic Termination' -> Severity: Critical (kappa = 0.96 >= 0.85).",
        },
        {
          timestamp: now,
          agent: "Synthesis Agent",
          action: "Workpaper Generation",
          details: "Generated Executive Summary, Risk Matrix, Required Consents Schedule, and native Excel workpaper.",
        },
      ],
    };

    db.prepare(
      "INSERT INTO ma_graph_runs(id, workspace_id, user_id, document_id, perspective, status, state_json, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
    ).run(
      runId,
      ws.id,
      user.id,
      primaryDocId,
      "buyer",
      "completed",
      await encryptText(JSON.stringify(seededState)),
      now,
      now,
    );
  }

  console.log("Axiom Research Data seeded successfully.");
}

// Execute directly if run as CLI
if (process.argv[1]?.endsWith("seed-data.ts") || process.argv[1]?.endsWith("seed-data.js")) {
  seedResearchData().then(() => process.exit(0)).catch((err) => {
    console.error("Seeding error:", err);
    process.exit(1);
  });
}
