import sys
import json
import pandas as pd
from pathlib import Path

def export_report_to_excel(json_data_path: str, output_excel_path: str):
    with open(json_data_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    report = data.get("report", {})
    contract_id = data.get("contract_id", "Axiom_Diligence")
    doc_name = data.get("document_name", "Agreement")
    perspective = data.get("perspective", "buyer").upper()

    # Sheet 1: Executive Summary DataFrame
    summary_data = [
        {"Field": "Agreement Name", "Value": doc_name},
        {"Field": "Deal Perspective", "Value": f"{perspective} Position"},
        {"Field": "Diligence Run ID", "Value": contract_id},
        {"Field": "Generated Timestamp", "Value": report.get("generated_at", "")},
        {"Field": "Total Clauses Analyzed", "Value": report.get("total_clauses_extracted", 0)},
        {"Field": "Verified Risk Provisions", "Value": report.get("verified_risks_count", 0)},
        {"Field": "Critical Severity Count", "Value": report.get("critical_count", 0)},
        {"Field": "High Severity Count", "Value": report.get("high_count", 0)},
        {"Field": "Medium Severity Count", "Value": report.get("medium_count", 0)},
        {"Field": "Low Severity Count", "Value": report.get("low_count", 0)},
        {"Field": "Executive Synthesis", "Value": report.get("executive_summary", "")},
    ]
    df_summary = pd.DataFrame(summary_data)

    # Sheet 2: Risk Matrix DataFrame
    risk_matrix = report.get("risk_matrix", [])
    matrix_rows = []
    for item in risk_matrix:
        matrix_rows.append({
            "Clause / Section": item.get("clause_label", ""),
            "Severity": item.get("severity", ""),
            "Confidence (κ)": item.get("confidence_score", 0.0),
            "Trigger Event": item.get("trigger", ""),
            "Consequence / Remedy": item.get("consequence", ""),
            "Conditions & Carve-Outs": item.get("conditions", ""),
            "Page": item.get("page_number", 1),
            "Verified By": item.get("verification_source", "Judge Agent"),
            "Attorney Ruling Notes": item.get("attorney_notes", ""),
            "Verbatim Citation": item.get("evidence_citation", ""),
        })
    df_matrix = pd.DataFrame(matrix_rows) if matrix_rows else pd.DataFrame(columns=["Clause", "Severity", "Trigger"])

    # Sheet 3: Required Consents DataFrame
    consents = report.get("required_consents", [])
    df_consents = pd.DataFrame(consents) if consents else pd.DataFrame(columns=["counterparty_clause", "requirement", "deadline_or_notice", "page"])
    if not df_consents.empty:
        df_consents.rename(columns={
            "counterparty_clause": "Clause",
            "requirement": "Consent Requirement",
            "deadline_or_notice": "Notice / Timing",
            "page": "Page"
        }, inplace=True)

    # Sheet 4: Contractual Obligations DataFrame
    obligations = report.get("contractual_obligations", [])
    df_obligations = pd.DataFrame(obligations) if obligations else pd.DataFrame(columns=["clause", "responsible_party", "action_required", "timing"])
    if not df_obligations.empty:
        df_obligations.rename(columns={
            "clause": "Clause",
            "responsible_party": "Responsible Party",
            "action_required": "Action Required",
            "timing": "Timing"
        }, inplace=True)

    # Sheet 5: Research Benchmark Baseline (Table VII from Paper)
    benchmark_data = [
        {
            "System Architecture": "Monolithic LLM (Zero-shot GPT-4)",
            "Extraction Recall (R)": "68.5%",
            "Classification Precision (P)": "72.1%",
            "Contextual Hallucination Rate (H)": "14.2%",
            "Operational Review Time": "145s (limited scope)"
        },
        {
            "System Architecture": "Standard RAG Pipeline",
            "Extraction Recall (R)": "81.2%",
            "Classification Precision (P)": "78.4%",
            "Contextual Hallucination Rate (H)": "8.7%",
            "Operational Review Time": "165s"
        },
        {
            "System Architecture": "Axiom AI (LangGraph Multi-Agent)",
            "Extraction Recall (R)": "98.4%",
            "Classification Precision (P)": "95.6%",
            "Contextual Hallucination Rate (H)": "1.1%",
            "Operational Review Time": "145s (Full Multi-Hop & Grounded)"
        }
    ]
    df_benchmark = pd.DataFrame(benchmark_data)

    # Write to Multi-Sheet Excel Workbook
    with pd.ExcelWriter(output_excel_path, engine="openpyxl") as writer:
        df_summary.to_excel(writer, sheet_name="Executive Summary", index=False)
        df_matrix.to_excel(writer, sheet_name="Risk Matrix", index=False)
        df_consents.to_excel(writer, sheet_name="Required Consents", index=False)
        df_obligations.to_excel(writer, sheet_name="Contractual Obligations", index=False)
        df_benchmark.to_excel(writer, sheet_name="Research Benchmark (Table VII)", index=False)

    print(f"SUCCESS: Exported multi-sheet Excel workpaper to {output_excel_path}")

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python export_excel.py <input_json> <output_xlsx>")
        sys.exit(1)
    export_report_to_excel(sys.argv[1], sys.argv[2])
