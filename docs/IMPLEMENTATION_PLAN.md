# Implementation plan and status

## Implemented in this first increment
- Original Axiom AI visual identity and responsive React application shell.
- Assistant conversation interface with keyboard submit, loading/error state, and local Ollama adapter.
- SQLite persistence for uploaded files and extracted text; upload/delete/list APIs.
- PDF, DOCX, TXT, and Markdown text extraction. Scanned PDF OCR is not included.
- Document selection for assistant context; prompt treats uploaded text as untrusted input.
- Legal research page links to India Code, Supreme Court of India, and eCourts portals.
- Health endpoint reports database and configured Ollama model availability.

## Remaining implementation phases
1. Install dependencies and validate production build.
2. Add authentication and tenant/document authorization before any multi-user deployment.
3. Add official source ingestion with licensing review, versioned corpus, retrieval, and citation verification.
4. Implement contract playbooks, clause comparison, review tables, matter spaces, reusable workflows, and audit history.
5. Add OCR, malware scanning, retention controls, structured logging, rate limits, and deployment hardening.
6. Test installed Ollama model and benchmark legal-task quality on verified hardware.

## Current constraints
Single-user local prototype; no authentication, external legal corpus, citation verification, workflow execution, cloud model adapter, or OCR. The assistant is unavailable until a compatible Ollama model is installed and its service is running. Model and host hardware have not been benchmarked.
