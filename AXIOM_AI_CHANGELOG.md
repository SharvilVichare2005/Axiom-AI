# Axiom AI — Changelog

Date: 19 October 2026

## Executive summary
Created the initial Axiom AI application from a clean, empty target. This is a local single-user prototype for Indian legal professionals, with an original legal workspace interface, local API, SQLite persistence, document text extraction, and an optional local Ollama provider.

## Product and feature research
Reviewed publicly accessible Harvey product pages and support material. Public descriptions identify Assistant, Vault, Knowledge, Spaces, Workflows, Agents, Contract Intelligence, and Command Center. Findings and their limitations are recorded in `docs/REVERSE_ENGINEERING_REPORT.md`; requirements are in `docs/PRODUCT_REQUIREMENTS.md`. This was a public web research pass. The installed Reverse Engineer Anything skill was read, but its analysis MCP was not connected and no REA evidence IDs or runtime inspection are claimed. Ruflo/Infimium tools were not exposed in the session.

## Architecture and design
React, TypeScript, Vite, Express, SQLite, Ollama-compatible local inference, and an upload/extraction API. Design system uses a restrained warm-gray surface, evergreen accent, Manrope headings, compact DM Sans UI, responsive sidebar, and accessible focus states. Details in `docs/DESIGN_SYSTEM.md` and `docs/TECHNICAL_ARCHITECTURE.md`.

## Features implemented
- Responsive navigation and assistant screen with starter prompts and conversation states.
- Upload/list/delete for PDF, DOCX, TXT, and Markdown; extracted text persisted in SQLite.
- Optional selected-document context in chat.
- Ollama health check and chat completion with a cautious legal prompt.
- India Code, Supreme Court, and eCourts source links.

## Backend, data, security, privacy
SQLite stores documents and extracted text. Upload size is capped by configuration; accepted MIME types are checked; filenames are replaced with random storage names. Uploaded document text is treated as untrusted prompt input. API binds to loopback. There is no authentication, tenant isolation, malware scanner, audit system, or production security certification; use only as a local prototype.

## AI and legal research
Default adapter configuration: Ollama at `http://127.0.0.1:11434`, model `llama3.2:3b`. This is an unverified configuration choice, not a claim that the model is installed or suitable for the host. No local model benchmark was run. No external legal corpus, retrieval index, or citation verification exists; links are navigational sources, not citations proving generated claims.

## Tests and builds
`npm install` completed (243 packages added; npm reported 3 moderate vulnerabilities). `npm run typecheck` passed. `npm run build` passed (Vite transformed 1579 modules). API checks passed for health/database initialization, TXT upload, list, delete (204), and controlled missing-Ollama response (503). DOCX/PDF parsing and live inference remain unverified.

## Run instructions
1. Install Node.js 20+ and Ollama separately.
2. Copy `.env.example` to `.env`, choose an Ollama model that fits available hardware, then run `ollama pull <model>` and start Ollama.
3. Run `npm install`, then `npm run dev` from the project root.
4. Open the Vite URL shown in the terminal. The API listens on `127.0.0.1:8787`.

## Files and references
See `docs/` for reverse-engineering report, product requirements, design system, architecture, implementation plan, AI model evaluation, and test plan. The project entry files are `src/App.tsx`, `src/styles.css`, and `server/index.ts`.

## Known limitations and future improvements
No user login, multi-user controls, secure tenant boundary, OCR, official legal data ingestion, citation verification, structured contract review, functional workflows, matters, or tests are complete. Next: validate dependency build, add auth and security controls, implement licensed source ingestion and verifiable RAG, test local model inference, then add legal workflows.
