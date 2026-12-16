import sys
import json
import re
import html
import pymupdf
from pathlib import Path

def format_tracked_html(text: str) -> str:
    """Convert ~~strikethrough~~ to <del> and **bold** to <ins> for tracked diff."""
    if not text:
        return ""
    escaped = html.escape(text)
    # Convert ~~deleted text~~ to <del>
    escaped = re.sub(r'~~([\s\S]*?)~~', r'<del>\1</del>', escaped)
    # Convert **inserted text** to <ins>
    escaped = re.sub(r'\*\*([\s\S]*?)\*\*', r'<ins>\1</ins>', escaped)
    return escaped

def member_ratings(section):
    """Read explicit ratings on risk headings or their following Severity lines."""
    ratings = {}
    current = None
    for raw in section.splitlines():
        line = raw.replace("**", "").strip()
        heading = re.match(r"^(?:#{1,6}\s*|[-*•]\s*|\d+\.\s*)?(?:risk\s+)?R(\d+)\b", line, re.I)
        if heading:
            current = heading[1]
            ratings.setdefault(current, set())
            line = line[heading.end():]
        elif line.startswith("#"):
            current = None
        if current is None:
            continue
        severity = re.search(r"\b(?:severity|risk level|rating)\s*[:=-]\s*(critical|high|medium|low)\b", line, re.I)
        if heading and not severity:
            severity = re.match(r"^[\s:|(\[–—-]*(critical|high|medium|low)(?: risk)?(?=\s*[\])|:–—-]|\s*$)", line, re.I)
        if severity:
            ratings[current].add(severity[1].lower())
    return ratings


def member_html(value):
    safe = html.escape(value)
    safe = re.sub(r"(?m)^#{1,6} +(.+)$", r"<b>\1</b>", safe)
    safe = re.sub(r"(?m)^\s*[-*] +", "&bull; ", safe)
    return re.sub(r"\*\*([^*\n]+)\*\*", r"<b>\1</b>", safe).replace("\n","<br>")


def export_report_to_pdf(json_data_path: str, output_pdf_path: str):
    if json_data_path == "-":
        data = json.loads(sys.stdin.buffer.read())
    else:
        with open(json_data_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    member = data.get("member_review")
    if member:
        data["document_name"] = ", ".join(member["files"])
        data["report"] = {"generated_at":member["date"], "executive_summary":"\n".join(member["highlights"])}

    report = data.get("report", {})
    contract_id = data.get("contract_id", "Axiom_Diligence")
    doc_name = data.get("document_name", "Agreement.pdf")
    perspective = data.get("perspective", "buyer").upper()
    generated_at = report.get("generated_at", "")

    critical_count = report.get("critical_count", 0)
    high_count = report.get("high_count", 0)
    medium_count = report.get("medium_count", 0)
    low_count = report.get("low_count", 0)
    total_verified = report.get("verified_risks_count", 0)

    # Calculate Contagion Index
    contagion_score = min(100, (critical_count * 28) + (high_count * 14) + (medium_count * 6))
    contagion_level = "CRITICAL" if contagion_score >= 70 else ("ELEVATED" if contagion_score >= 40 else "MODERATE")

    if member:
        # Count only explicit, distinct risk IDs. Missing ratings are not zero risk.
        ids = member_ratings(member["sections"][2])
        if ids and all(len(v)==1 for v in ids.values()):
            critical_count,high_count,medium_count,low_count = [sum(k in v for v in ids.values()) for k in ("critical","high","medium","low")]
            contagion_score = min(100, critical_count*28 + high_count*14 + medium_count*6)
            contagion_level = "CRITICAL" if contagion_score>=70 else "ELEVATED" if contagion_score>=40 else "MODERATE" if contagion_score else "LOW"
        else:
            critical_count=high_count=medium_count=low_count=contagion_score="N/A"
            contagion_level="UNRATED"

    # Build HTML Content
    html_parts = []

    # Styling
    html_parts.append("""
    <style>
      body {
        font-family: Helvetica, Arial, sans-serif;
        font-size: 9.5pt;
        color: #1e293b;
        line-height: 1.5;
        margin: 0;
        padding: 0;
      }
      h1 {
        font-size: 20pt;
        font-weight: 700;
        color: #09090b;
        margin: 0 0 6px 0;
        letter-spacing: -0.5px;
      }
      h2 {
        font-size: 13pt;
        font-weight: 700;
        color: #0f172a;
        margin: 18px 0 8px 0;
        border-bottom: 1.5px solid #0f172a;
        padding-bottom: 4px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      h3 {
        font-size: 11pt;
        font-weight: 700;
        color: #1e293b;
        margin: 0 0 6px 0;
      }
      .brand-bar {
        border-bottom: 2px solid #09090b;
        padding-bottom: 10px;
        margin-bottom: 14px;
      }
      .brand-title {
        font-size: 10pt;
        font-weight: 800;
        letter-spacing: 2px;
        color: #475569;
        text-transform: uppercase;
      }
      .doc-meta-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 16px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
      }
      .doc-meta-table td {
        padding: 6px 10px;
        font-size: 8.5pt;
        border-bottom: 1px solid #f1f5f9;
      }
      .meta-label {
        font-weight: 700;
        color: #64748b;
        width: 25%;
        text-transform: uppercase;
        font-size: 7.5pt;
        letter-spacing: 0.5px;
      }
      .meta-val {
        color: #0f172a;
        font-weight: 600;
      }
      .summary-box {
        background: #f8fafc;
        border-left: 4px solid #0f172a;
        border-top: 1px solid #e2e8f0;
        border-right: 1px solid #e2e8f0;
        border-bottom: 1px solid #e2e8f0;
        padding: 12px 14px;
        margin-bottom: 16px;
        font-size: 9.5pt;
        line-height: 1.6;
        color: #334155;
      }
      .kpi-row {
        width: 100%;
        border-collapse: separate;
        border-spacing: 6px;
        margin-bottom: 16px;
      }
      .kpi-cell {
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        padding: 8px 10px;
        text-align: center;
        background: #ffffff;
      }
      .kpi-num {
        font-size: 16pt;
        font-weight: 800;
        display: block;
      }
      .kpi-lbl {
        font-size: 7.5pt;
        font-weight: 700;
        text-transform: uppercase;
        color: #64748b;
        letter-spacing: 0.5px;
      }
      .badge-crit { color: #dc2626; background: #fef2f2; border-color: #fca5a5; }
      .badge-high { color: #ea580c; background: #fff7ed; border-color: #fdba74; }
      .badge-med { color: #ca8a04; background: #fefce8; border-color: #fde047; }
      .badge-low { color: #475569; background: #f8fafc; border-color: #cbd5e1; }

      .finding-card {
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 12px 14px;
        margin-bottom: 14px;
        background: #ffffff;
      }
      .finding-header {
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 6px;
        margin-bottom: 8px;
      }
      .finding-title {
        font-size: 11pt;
        font-weight: 700;
        color: #0f172a;
      }
      .pill {
        display: inline-block;
        padding: 2px 7px;
        border-radius: 4px;
        font-size: 7.5pt;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-right: 6px;
      }
      .pill-crit { background: #fee2e2; color: #991b1b; }
      .pill-high { background: #ffedd5; color: #9a3412; }
      .pill-med { background: #fef9c3; color: #854d0e; }
      .pill-low { background: #f1f5f9; color: #475569; }

      .pill-playbook { background: #f5f3ff; color: #6d28d9; border: 1px solid #ddd6fe; }
      .pill-statute { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      .pill-judicial { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; }
      .pill-precedent { background: #f0fdfa; color: #0d9488; border: 1px solid #99f6e4; }
      .pill-market { background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; }

      .field-row {
        margin-bottom: 6px;
      }
      .field-lbl {
        font-weight: 700;
        color: #475569;
        font-size: 8.5pt;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }
      .citation-quote {
        background: #f8fafc;
        border-left: 3px solid #64748b;
        padding: 6px 10px;
        font-family: Georgia, serif;
        font-style: italic;
        color: #334155;
        font-size: 9pt;
        margin: 6px 0 10px 0;
      }
      .solution-box {
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        border-radius: 5px;
        padding: 10px 12px;
        margin-top: 8px;
      }
      .solution-head {
        font-size: 8.5pt;
        font-weight: 800;
        color: #166534;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 4px;
      }
      .redline-text {
        font-family: Georgia, serif;
        font-size: 9pt;
        line-height: 1.6;
        color: #1c1917;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 4px;
        padding: 8px 10px;
        margin-top: 6px;
      }
      del {
        background: #fee2e2;
        color: #991b1b;
        text-decoration: line-through;
        padding: 1px 3px;
      }
      ins {
        background: #dcfce7;
        color: #166534;
        text-decoration: none;
        font-weight: 700;
        padding: 1px 3px;
      }
      .authority-source {
        font-size: 8.5pt;
        color: #334155;
        margin-top: 6px;
      }
      .consents-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10px;
        margin-bottom: 18px;
        font-size: 8.5pt;
      }
      .consents-table th {
        background: #0f172a;
        color: #ffffff;
        padding: 6px 10px;
        text-align: left;
        font-size: 8pt;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .consents-table td {
        border: 1px solid #e2e8f0;
        padding: 6px 10px;
        color: #334155;
      }
      .attestation-block {
        border-top: 2px solid #0f172a;
        padding-top: 14px;
        margin-top: 20px;
      }
      .sign-line {
        display: inline-block;
        width: 220px;
        border-bottom: 1px solid #0f172a;
        margin-top: 30px;
      }
    </style>
    """)

    # Cover & Header
    html_parts.append(f"""
    <div class="brand-bar">
      <div class="brand-title">Axiom AI Legal Workspace &middot; Autonomous M&amp;A Diligence</div>
    </div>
    <h1>M&amp;A Due Diligence &amp; Solution Report</h1>
    <p style="color: #64748b; font-size: 9pt; margin-top: 0;">
      Comprehensive multi-agent legal audit, contractual risk inventory, and authority-grounded redline solutions.
    </p>

    <table class="doc-meta-table">
      <tr>
        <td class="meta-label">Target Agreement:</td>
        <td class="meta-val">{html.escape(doc_name)}</td>
        <td class="meta-label">Deal Perspective:</td>
        <td class="meta-val">{perspective} (Strict Covenants)</td>
      </tr>
      <tr>
        <td class="meta-label">Diligence Run ID:</td>
        <td class="meta-val">{html.escape(contract_id[:16])}...</td>
        <td class="meta-label">Report Timestamp:</td>
        <td class="meta-val">{html.escape(generated_at or 'Verified Session')}</td>
      </tr>
      <tr>
        <td class="meta-label">Reviewing Engine:</td>
        <td class="meta-val">LangGraph 4-Agent DAG (Extraction &rarr; Risk &rarr; Judge &rarr; Synthesis)</td>
        <td class="meta-label">Verification Source:</td>
        <td class="meta-val">Human-in-the-Loop (HITL) Attorney Gate &amp; Table IV Rules</td>
      </tr>
    </table>
    """)

    # KPI / Contagion Index Row
    html_parts.append(f"""
    <table class="kpi-row">
      <tr>
        <td class="kpi-cell badge-crit">
          <span class="kpi-num">{critical_count}</span>
          <span class="kpi-lbl">Critical Liabilities</span>
        </td>
        <td class="kpi-cell badge-high">
          <span class="kpi-num">{high_count}</span>
          <span class="kpi-lbl">High Risks</span>
        </td>
        <td class="kpi-cell badge-med">
          <span class="kpi-num">{medium_count}</span>
          <span class="kpi-lbl">Medium Risks</span>
        </td>
        <td class="kpi-cell badge-low">
          <span class="kpi-num">{low_count}</span>
          <span class="kpi-lbl">Notice / Low</span>
        </td>
        <td class="kpi-cell" style="background: #0f172a; color: #ffffff;">
          <span class="kpi-num" style="color: #ffffff;">{contagion_score} / 100</span>
          <span class="kpi-lbl" style="color: #94a3b8;">Contagion Index ({contagion_level})</span>
        </td>
      </tr>
    </table>
    """)

    # Executive Summary
    exec_summary = report.get("executive_summary", "No executive summary recorded.")
    html_parts.append(f"""
    <h2>1. Executive Diligence Summary</h2>
    <div class="summary-box">
      {member_html(exec_summary) if member else html.escape(exec_summary).replace(chr(10), '<br>')}
    </div>
    """)

    # Grounded Risk Inventory & Solutions
    html_parts.append("<h2>2. Grounded Risk Inventory &amp; Proposed Solutions</h2>")
    risk_matrix = report.get("risk_matrix", [])

    if member:
        overview, clauses, risks, fixes = map(member_html, member["sections"])
        html_parts.append(f"""
        <div class="finding-card">
          <div class="pill pill-high">Risk assessment</div>
          <div>{risks}</div>
          <div class="solution-box"><div class="solution-head">Proposed solutions &amp; amendments</div>{fixes}</div>
        </div>
        <h2>3. Agreement Analysis &amp; Supporting Evidence</h2>
        <h3>Document overview</h3>{overview}
        <h3>Clause analysis</h3>{clauses}
        <h3>Source excerpts</h3>
        """)
        for passage in member["sources"]:
            html_parts.append('<div class="summary-box">'+html.escape(passage).replace("\n","<br>")+'</div>')
    elif not risk_matrix:
        html_parts.append("<p style='color: #64748b;'>No risk clauses flagged in this diligence run.</p>")
    else:
        for idx, item in enumerate(risk_matrix):
            clause_label = item.get("clause_label", f"Clause {idx + 1}")
            severity = item.get("severity", "Medium")
            page_num = item.get("page_number", 1)
            trigger = item.get("trigger", "Assignment or ownership transfer")
            consequence = item.get("consequence", "Termination right or consent required")
            conditions = item.get("conditions", "No cure rights specified")
            citation = item.get("evidence_citation", "")
            notes = item.get("attorney_notes", "")
            verified_by = item.get("verification_source", "Judge Agent")

            pill_sev_class = "pill-crit" if severity == "Critical" else ("pill-high" if severity == "High" else ("pill-med" if severity == "Medium" else "pill-low"))

            # Authority Grounding Details
            grounded = item.get("grounded_recommendation")
            basis = grounded.get("basis") if grounded else None

            auth_type = basis.get("authority_type", "Corporate Playbook") if basis else "Corporate Playbook"
            auth_src = basis.get("authority_source", "Corporate M&A Playbook v2.1") if basis else "Corporate M&A Playbook v2.1"
            auth_ref = basis.get("authority_reference", "Table IV Mandatory Policy") if basis else "Section 4.2.1"
            auth_priority = basis.get("rule_priority", "P1 (Mandatory Policy)") if basis else "P1 (Mandatory Policy)"
            rationale = basis.get("rationale", "") if basis else ""
            limitation = basis.get("limitation", "") if basis else ""

            # Proposed Redline & Clean
            proposed_redline = grounded.get("proposed_redline") if grounded else ""
            clean_revised = grounded.get("clean_revised") if grounded else ""

            if not proposed_redline and citation:
                # Fallback to standard Table IV reform if missing
                if re.search(r'terminate', citation, re.IGNORECASE):
                    proposed_redline = re.sub(
                        r'(terminate\s+automatically|immediate(?:ly)?\s+terminate|shall\s+terminate)',
                        r'~~\1~~ **not terminate without giving thirty (30) days prior written notice and affording thirty (30) days to cure**',
                        citation,
                        flags=re.IGNORECASE
                    )
                    clean_revised = re.sub(
                        r'(terminate\s+automatically|immediate(?:ly)?\s+terminate|shall\s+terminate)',
                        r'not terminate without giving thirty (30) days prior written notice and affording thirty (30) days to cure',
                        citation,
                        flags=re.IGNORECASE
                    )
                    rationale = f"Enforces mandatory firm policy under {auth_src}. Prohibits immediate forfeiture without notice."
                else:
                    proposed_redline = f"**[Proposed Amendment pursuant to Table IV]**: {citation}"
                    clean_revised = citation
                    rationale = f"Standard negotiation adjustment pursuant to {auth_src}."

            pill_auth_class = "pill-playbook"
            if auth_type == "Statutory Law":
                pill_auth_class = "pill-statute"
            elif auth_type == "Judicial Authority":
                pill_auth_class = "pill-judicial"
            elif auth_type == "Historical Precedent":
                pill_auth_class = "pill-precedent"
            elif auth_type == "Market Standard":
                pill_auth_class = "pill-market"

            html_parts.append(f"""
            <div class="finding-card">
              <div class="finding-header">
                <span class="pill {pill_sev_class}">{severity}</span>
                <span class="finding-title">{html.escape(clause_label)}</span>
                <span style="float: right; font-size: 8pt; color: #64748b;">Page {page_num} &middot; Verified by {html.escape(verified_by)}</span>
              </div>

              <div class="field-row">
                <span class="field-lbl">Trigger Event:</span>
                <span style="color: #0f172a;">{html.escape(trigger)}</span>
              </div>
              <div class="field-row">
                <span class="field-lbl">Consequence / Counterparty Remedy:</span>
                <span style="color: #991b1b; font-weight: 600;">{html.escape(consequence)}</span>
              </div>
              <div class="field-row">
                <span class="field-lbl">Conditions &amp; Carve-Outs:</span>
                <span>{html.escape(conditions)}</span>
              </div>

              {f'<div class="field-row"><span class="field-lbl" style="color: #b45309;">Counsel Determination:</span> <span style="color: #78350f;">{html.escape(notes)}</span></div>' if notes else ''}

              <div style="margin-top: 6px;">
                <span class="field-lbl">Verbatim Source Citation:</span>
                <div class="citation-quote">&ldquo;{html.escape(citation)}&rdquo;</div>
              </div>

              <!-- Proposed Redline Solution & Authority -->
              <div class="solution-box">
                <div class="solution-head">&#9878; Grounded Solution &amp; Redline Amendment</div>
                <div style="margin-bottom: 6px;">
                  <span class="pill {pill_auth_class}">{html.escape(auth_type)}</span>
                  <span style="font-size: 8.5pt; font-weight: 700; color: #0f172a;">{html.escape(auth_src)} &middot; {html.escape(auth_ref)}</span>
                  <span style="float: right; font-size: 7.5pt; font-weight: 700; color: #475569; text-transform: uppercase;">{html.escape(auth_priority)}</span>
                </div>

                <div style="font-size: 8.5pt; color: #1e293b; margin-bottom: 6px;">
                  <b>Defensible Basis:</b> {html.escape(rationale)}
                </div>

                <div class="redline-text">
                  <b>Tracked Diff:</b><br>
                  {format_tracked_html(proposed_redline)}
                </div>

                <div style="margin-top: 6px; font-size: 8pt; color: #475569;">
                  <b>Clean Revised Text (for insertion):</b><br>
                  <span style="color: #0f172a; font-family: Georgia, serif;">{html.escape(clean_revised)}</span>
                </div>

                {f'<div style="margin-top: 6px; font-size: 8pt; color: #b45309; background: #fffbeb; padding: 4px 6px; border-radius: 4px;"><b>Limitation:</b> {html.escape(limitation)}</div>' if limitation else ''}
              </div>
            </div>
            """)

    # Required Consents & Regulatory Notices Table
    consents = report.get("required_consents", [])
    if consents:
        html_parts.append("""
        <h2>3. Required Third-Party Consents &amp; Regulatory Notices</h2>
        <table class="consents-table">
          <thead>
            <tr>
              <th style="width: 30%;">Clause / Counterparty</th>
              <th style="width: 40%;">Consent Requirement</th>
              <th style="width: 20%;">Notice Deadline</th>
              <th style="width: 10%;">Page</th>
            </tr>
          </thead>
          <tbody>
        """)
        for c in consents:
            html_parts.append(f"""
            <tr>
              <td><b>{html.escape(c.get('counterparty_clause', ''))}</b></td>
              <td>{html.escape(c.get('requirement', ''))}</td>
              <td style="color: #b45309; font-weight: 600;">{html.escape(c.get('deadline_or_notice', ''))}</td>
              <td>Page {c.get('page', 1)}</td>
            </tr>
            """)
        html_parts.append("</tbody></table>")

    # Attestation & Counsel Sign-off Block
    html_parts.append("""
    <div class="attestation-block">
      <h2>4. Legal Attestation &amp; Sign-off</h2>
      <p style="font-size: 8.5pt; color: #475569; line-height: 1.5;">
        This document represents an official AI-assisted legal due diligence report generated via Axiom AI's LangGraph 4-Agent DAG
        architecture with Human-in-the-Loop attorney review. All contractual recommendations, proposed redline modifications, and risk mitigations
        have been verified against institutional corporate playbooks, historical transaction precedents, and statutory governance mandates.
      </p>

      <table style="width: 100%; margin-top: 20px;">
        <tr>
          <td style="width: 50%; vertical-align: top;">
            <div class="sign-line"></div>
            <p style="font-size: 8.5pt; margin: 4px 0 0 0;"><b>Reviewing M&amp;A Counsel</b></p>
            <p style="font-size: 7.5pt; color: #64748b; margin: 2px 0 0 0;">Supervising Legal Partner &middot; Corporate / M&amp;A Practice</p>
          </td>
          <td style="width: 50%; vertical-align: top;">
            <div class="sign-line"></div>
            <p style="font-size: 8.5pt; margin: 4px 0 0 0;"><b>Attestation Date</b></p>
            <p style="font-size: 7.5pt; color: #64748b; margin: 2px 0 0 0;">Axiom AI Cryptographically Sealed Workpaper</p>
          </td>
        </tr>
      </table>
    </div>
    """)

    if member:
        title = html.escape(member["title"])
        # Adjust template text only, never the supplied document passages.
        top = html_parts[1]
        top = top.replace("Autonomous M&amp;A Diligence","Multi-agent Diligence").replace("M&amp;A Due Diligence", "M&amp;A Due Diligence" if title=="M&amp;A diligence" else title+" - Diligence")
        top = top.replace("authority-grounded redline solutions","proposed solutions").replace("Deal Perspective:", "Review Type:").replace("BUYER (Strict Covenants)",title)
        top = top.replace("Extraction &rarr; Risk &rarr; Judge &rarr; Synthesis","Overview / Clauses / Risks / Fixes").replace("Human-in-the-Loop (HITL) Attorney Gate &amp; Table IV Rules","Document excerpts / AI analysis")
        top = top.replace("Target Agreement:", "File:").replace("Review Type:", "Type:").replace("Diligence Run ID:", "Run:").replace("Report Timestamp:", "Date:").replace("Reviewing Engine:", "AI:").replace("Verification Source:", "Basis:")
        html_parts[1]=top
        html_parts[-1]=re.sub(r"This document represents.*?mandates\.", "AI-generated draft based on selected passages. Ratings use explicitly labelled risk IDs. N/A means insufficient rating data. Verify against the original documents before signing. No attorney approval is recorded.",html_parts[-1],flags=re.S).replace("Axiom AI Cryptographically Sealed Workpaper","For completion by reviewing counsel").replace("Reviewing M&amp;A Counsel","Reviewing Counsel").replace("Corporate / M&amp;A Practice","Legal Review")
    full_html = "".join(html_parts)

    # MuPDF Story Pagination
    story = pymupdf.Story(html=full_html)

    def rectfn(rect_num, filled):
        mediabox = pymupdf.Rect(0, 0, 595, 842)  # A4 size
        rect = pymupdf.Rect(36, 42, 559, 800)     # Printable area leaving margins for header/footer
        return mediabox, rect, None

    doc = story.write_with_links(rectfn)

    # Post-processing: Add Running Headers & Footers to all pages
    total_pages = len(doc)
    for idx, page in enumerate(doc):
        # Header line & text
        page.draw_line(pymupdf.Point(36, 32), pymupdf.Point(559, 32), color=(0.8, 0.82, 0.86), width=0.5)
        page.insert_text(pymupdf.Point(36, 25), "AXIOM AI — LEGAL DUE DILIGENCE & SOLUTION REPORT", fontsize=7, color=(0.35, 0.4, 0.45))
        page.insert_text(pymupdf.Point(420, 25), "CONFIDENTIAL / WORK PRODUCT", fontsize=7, color=(0.55, 0.4, 0.4))

        # Footer line & text
        page.draw_line(pymupdf.Point(36, 812), pymupdf.Point(559, 812), color=(0.8, 0.82, 0.86), width=0.5)
        page.insert_text(pymupdf.Point(36, 824), f"Document: {doc_name[:65]}  /  Axiom AI" if member else f"Document: {doc_name} &middot; LangGraph 4-Agent DAG &middot; Table IV Playbook Grounded", fontsize=7, color=(0.35, 0.4, 0.45))
        page.insert_text(pymupdf.Point(505, 824), f"Page {idx + 1} of {total_pages}", fontsize=7, color=(0.35, 0.4, 0.45))

    if output_pdf_path=="-":
        sys.stdout.buffer.write(doc.tobytes(deflate=True))
        return
    doc.save(output_pdf_path)
    print(f"SUCCESS: Exported {total_pages}-page PDF Diligence Report to {output_pdf_path}")

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python export_pdf.py <input_json> <output_pdf>")
        sys.exit(1)
    export_report_to_pdf(sys.argv[1], sys.argv[2])
