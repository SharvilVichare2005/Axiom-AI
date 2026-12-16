import type { SynthesisReport } from "./langgraph-engine.js";

/**
 * Escapes a cell value for standard CSV format.
 */
function escapeCsv(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '""';
  const str = String(value).replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Generates an Excel-compatible CSV export of the M&A Diligence Risk Matrix.
 * Matches the specification from Section VI.D and Section IX of the Axiom AI research paper:
 * "formats the data into an executive summary... generates a risk matrix, a summary of required
 * consents, and a mapped list of all contractual obligations tied to the M&A transaction."
 */
export function generateRiskMatrixCsv(report: SynthesisReport): string {
  const lines: string[] = [];

  // 1. Executive Summary Block
  lines.push("=== AXIOM AI: M&A DUE DILIGENCE EXECUTIVE SUMMARY ===");
  lines.push(`Generated At,${escapeCsv(report.generated_at)}`);
  lines.push(`Total Clauses Extracted,${report.total_clauses_extracted}`);
  lines.push(`Verified Risk Findings,${report.verified_risks_count}`);
  lines.push(`Critical Risks,${report.critical_count}`);
  lines.push(`High Risks,${report.high_count}`);
  lines.push(`Medium Risks,${report.medium_count}`);
  lines.push(`Low Risks,${report.low_count}`);
  lines.push("");
  lines.push(`Summary,${escapeCsv(report.executive_summary)}`);
  lines.push("");

  // 2. Risk Matrix Table
  lines.push("=== RISK EVALUATION MATRIX ===");
  lines.push(
    [
      "Clause / Section",
      "Severity",
      "Confidence (\u03BA)",
      "Trigger Event",
      "Consequence / Remedy",
      "Conditions & Notice",
      "Page",
      "Verified By",
      "Attorney Notes",
      "Verbatim Citation",
    ].join(","),
  );

  for (const item of report.risk_matrix) {
    lines.push(
      [
        escapeCsv(item.clause_label),
        escapeCsv(item.severity),
        escapeCsv(item.confidence_score),
        escapeCsv(item.trigger),
        escapeCsv(item.consequence),
        escapeCsv(item.conditions),
        escapeCsv(item.page_number),
        escapeCsv(item.verification_source),
        escapeCsv(item.attorney_notes || ""),
        escapeCsv(item.evidence_citation),
      ].join(","),
    );
  }
  lines.push("");

  // 3. Required Consents Schedule
  lines.push("=== REQUIRED COUNTERPARTY CONSENTS SCHEDULE ===");
  lines.push(
    ["Clause", "Consent Requirement", "Notice / Timing", "Page"].join(","),
  );

  for (const consent of report.required_consents) {
    lines.push(
      [
        escapeCsv(consent.counterparty_clause),
        escapeCsv(consent.requirement),
        escapeCsv(consent.deadline_or_notice),
        escapeCsv(consent.page),
      ].join(","),
    );
  }
  lines.push("");

  // 4. Contractual Obligations
  lines.push("=== M&A TRANSACTION OBLIGATIONS ===");
  lines.push(
    ["Clause", "Responsible Party", "Action Required", "Timing"].join(","),
  );

  for (const obl of report.contractual_obligations) {
    lines.push(
      [
        escapeCsv(obl.clause),
        escapeCsv(obl.responsible_party),
        escapeCsv(obl.action_required),
        escapeCsv(obl.timing),
      ].join(","),
    );
  }

  return lines.join("\r\n");
}
