# Axiom AI product requirements

**Status:** Research-derived draft for engineering review. **Product:** Indian legal-work workspace. **Basis:** Harvey public research in [REVERSE_ENGINEERING_REPORT.md](REVERSE_ENGINEERING_REPORT.md). Requirements below are Axiom proposals, not claims about Harvey internals.

## Goal and users

Help Indian legal professionals research, analyze, draft, and review work with traceable sources and lawyer control over consequential decisions. Users include advocates/law firms, in-house legal teams, knowledge/legal operations staff, and workspace administrators.

## Principles

1. Ground answers in identifiable sources and link claims to passages.
2. Make jurisdiction and date explicit; do not silently mix jurisdictions or present stale law as current.
3. Treat generated work as a professional-review draft, not legal advice or sign-off.
4. Enforce matter confidentiality across documents, conversations, workflows, and outputs.
5. Share context only when authorized.
6. Show truthful states: complete, processing, unsupported, failed, or unverified.

## Functional requirements

### Workspace
- Persistent navigation to matters, Assistant, legal research, documents, workflows, knowledge, and admin.
- Search only objects the user may access.
- Matter organization, recent history, and reusable templates with ownership/sharing metadata.

### Assistant and drafting
- Accept tasks, attachments, and selected knowledge sources.
- Support Q&A, summaries, issue spotting, outlines, drafting, and editing.
- Display source identity and pinpoint citations; let users open cited passages.
- Preserve edits and prior versions during iteration.
- Export supported editable formats without implying legal verification.
- Show jurisdiction, source scope, and source/as-of date where known.

### Indian legal research
- Search configured Indian primary-law and licensed secondary-law sources only.
- Filter by jurisdiction, court/tribunal, date, type, and collection where metadata supports it.
- Show provenance and publication/update times.
- Provide paragraph/page pinpoints or disclose broader citation limits.
- Label unavailable sources; never fabricate citations.
- Add vendor integrations only after licensing, terms, and feasibility are confirmed.

### Documents and review
- Upload, organize, preview, and search inside permission-controlled matters.
- Track versions, type, processing state, OCR/extraction failures.
- Extract fields into review tables with source evidence per value.
- Q&A and summarize authorized document sets.
- Allow correction/export; mark machine outputs unverified until checked.

### Workflows
- Authorized users define reusable tasks with inputs, sources, instructions, output formats.
- Add approval before high-impact or external actions.
- Show progress, errors, citations, output, and audit events.
- Retry safely without duplicating side effects.
- Separate discovery, execution, editing, and publication permissions.
- Candidate workflows: case brief, chronology, contract issue list, diligence extraction, memo draft, regulatory change summary. Validate with practitioners before asserting reliability.

### Knowledge, collaboration, administration
- Curate precedents/templates/policies with owners, versions, access controls.
- Share selected matter documents/outputs with scoped permission and revocation; audit access changes.
- Support secure auth, roles, least privilege, tenant/matter boundaries.
- Audit access changes, uploads, exports, workflow runs, admin actions.
- Provide retention/deletion controls under approved policy.
- Expose model/source processing and integrations to admins.
- Obtain qualified Indian legal/security review before production assurances.

## Non-functional requirements

- Preserve work; show actionable errors and safe retries.
- Stream long-task status; process documents asynchronously.
- Accessible keyboard/screen-reader controls, adequate contrast, accessible tables.
- Responsive on laptop/tablet; optimize dense review for desktop.
- Encrypt at rest/in transit; enforce server-side authorization in search and retrieval.
- Monitor errors without unnecessary confidential content logging.
- Document and verify import/export/integration boundaries.
- English first with extensible multilingual OCR/search/UI.

## First usable release acceptance criteria

- Create/open a matter, upload a supported file, see accurate processing status.
- Ask over selected matter files and inspect supporting passages.
- Generate/edit a draft and retain prior versions.
- Run extraction and inspect evidence for each field.
- Block unauthorized matter access through navigation, search, and assistant context.
- Admins can inspect relevant access and workflow events.
- Provide empty/loading/success/unsupported/failure states.
- Expose Indian research only for connected, lawfully usable sources and show coverage/citation limitations.

## Out of scope until validated

Automated court filings or external communication; guarantees of legal correctness/currentness; exhaustive Indian case-law coverage without verified contracts and coverage measurement; certified translation; autonomous legal decisions; claims of matching Harvey scale, certifications, or controls before verified.

## Open decisions

1. Which Indian sources/providers are legally and technically usable?
2. Which jurisdictions/courts/tribunals/languages launch first?
3. What data residency, retention, encryption, and model processing requirements apply?
4. Which local/hosted models meet quality and hardware limits?
5. Which file formats and sizes are reliable?

Resolve by source diligence, practitioner interviews, and evaluation against representative Indian legal work.
