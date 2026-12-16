# Axiom AI Technical Architecture

**Status:** Proposed reference architecture based on the master build prompt. No repository stack, hardware, performance, or security posture has been verified. Technology selections below are recommendations pending workspace and deployment constraints.

## Goals and constraints

The intended platform serves Indian legal professionals with assistant conversations, matter-scoped documents, Vault, legal research, contract review/comparison, reusable workflows, knowledge repositories, and administration. It should support local Llama-compatible inference for suitable tasks, optional explicitly configured cloud providers, traceable sources, and strong document isolation.

The prompt reports older hardware (GT 710, 5th-generation Intel i5), but it is not independently verified. Prefer a CPU-first local inference baseline; do not assume that GPU can accelerate the chosen model. Legal corpus licenses, authoritative-source access, and production tenancy need separate confirmation.

## Recommended stack (subject to validation)

- Web: TypeScript with Next.js/React for routing and reusable accessible UI.
- API/workers: Python with FastAPI for document processing and AI ecosystem compatibility; API is the authorization boundary.
- Persistence: PostgreSQL for identity, workspaces, matters, metadata, messages, workflows, and audit events. Start with PostgreSQL full-text search; add `pgvector` only if semantic retrieval is justified and supported.
- File storage: local filesystem behind a storage adapter in development; private encrypted object storage in production. Never persist user-controlled paths directly.
- Background work: add a durable queue when asynchronous ingestion/workflows require it. Start with bounded workers; add Redis-backed queue only when justified.
- Local inference: provider adapter compatible with Ollama or another local endpoint, configured by environment. No model or server is assumed installed.
- Deployment: containers are a practical recommendation; topology, secrets manager, backups, and monitoring depend on target environment.

This is a coherent candidate stack, not a finding about existing code or an unconditional requirement. Keep initial deployment simple and add infrastructure based on measured need.

## Components and boundaries

1. **Web app:** presentation, routing, client state, upload UX, API calls. It holds no provider secrets and makes no authorization decisions.
2. **API:** authentication, validation, authorization, scope enforcement, persistence, rate limits, stable contracts.
3. **Domain modules:** identity/workspaces, matters, documents/Vault, conversations, research, contracts, workflows, knowledge, administration.
4. **Document pipeline:** upload checks, quarantine, parsing, normalization, chunking, metadata extraction, indexing, status.
5. **Retrieval:** scope-constrained lexical/optional vector retrieval, ranking, source references, access filtering before model context.
6. **AI gateway:** provider selection, prompt templates, bounded concurrency, timeout/cancellation, structured output validation, minimized telemetry.
7. **Worker:** asynchronous ingestion and long workflows using idempotent jobs and explicit retries.
8. **Storage/database:** durable metadata and content with separate retention, backup, and access policies.

Keep providers behind interfaces. Generation, embeddings, parsing/OCR, and retrieval are separate capabilities and may use different providers.

## Initial data model proposal

- `User`, `Session`, `Role`/`Membership`: identity and workspace-scoped permissions.
- `Workspace`: tenant/security boundary; matter records reference it.
- `Matter`, `MatterMember`: matter metadata and membership.
- `Document`: display filename, storage key, type, size, checksum, scope, classification, processing status, timestamps.
- `DocumentVersion`: immutable source versions and provenance.
- `DocumentChunk`: extracted text, page/section anchors, order, optional embedding reference; inherits parent access scope.
- `Conversation`, `Message`, `MessageSource`: turns, model/provider metadata, source references. Minimize sensitive content in logs.
- `ResearchSource`, `ResearchSession`: source metadata, jurisdiction, retrieval date, stable identifiers, quoted passages.
- `ReviewRun`, `Finding`, `ComparisonRun`: input versions, findings, clause locations, review status, links.
- `WorkflowDefinition`, `WorkflowVersion`, `WorkflowRun`, `WorkflowStepRun`: versioned definitions and resumable runs.
- `AuditEvent`: actor, action, target, scope, time, safe metadata; no raw legal text or secrets.

Use opaque identifiers, foreign keys, indexes for scope/status/created time, and pagination. Enforce scope in service logic and reinforce with PostgreSQL row-level security where feasible. Refine this model against real workflows.

## API contracts

Recommend a versioned REST API (`/api/v1`) with OpenAPI schemas. Example resources: `/auth/session`, `/me`, `/workspaces`, `/matters`, `/documents`, `/conversations`, `/research/search`, `/reviews`, `/comparisons`, `/workflows`, and `/workflow-runs`. Upload initiation and completion should be separate operations; authorized content access should stream through a checked endpoint or narrowly scoped short-lived URL.

Use typed schemas, consistent error codes and correlation IDs, idempotency keys for retried mutations, explicit async job status, cursor pagination, and allowlisted sorting. Finalize contracts before parallel frontend/backend implementation. The browser never receives long-lived storage credentials.

## Security, authorization, and privacy

Prefer a maintained OIDC provider or secure server-side sessions over custom password cryptography. Check authorization on every object access and every retrieval result. Default deny; derive scope from the authenticated principal and membership, not a client-supplied workspace ID. Define role permissions and matter restrictions explicitly.

Use TLS and deployment-appropriate encryption at rest. Keep secrets in environment configuration or a secrets manager. Define retention, deletion, backup, and export behavior. Logs/traces must avoid document text, prompts, tokens, and credentials by default. Make it explicit when data leaves the local environment for an optional cloud provider.

Treat uploaded files and retrieved passages as untrusted data; embedded instructions never override application policy. Validate size, extension and detected type, parser limits, archive expansion, and storage keys. Isolate parsing from the API process where practical. Escape rendered content and guard exports against formula injection where relevant.

These are design recommendations, not a claim of implementation, compliance, or security certification.

## Ingestion and retrieval flow

1. Authorize upload and assign a random storage key.
2. Enforce size/type policy and reject unsupported/encrypted files with a clear status.
3. Store privately and create an auditable document record.
4. Process asynchronously under CPU, memory, and time limits; record parser version and failures.
5. Extract text with page/section anchors; normalize and chunk without losing source offsets.
6. Index only after scope validation; optional embeddings use a separately configured provider.
7. At query time, filter to authorized scope before ranking, return source references, then generate against supplied context.
8. Preserve citations to document version/page/section and indicate insufficient sources when evidence is missing.

External Indian legal materials need a source registry: provider, court/statute/jurisdiction, publication/version date, URL/stable identifier, access terms, and retrieval timestamp. Do not claim comprehensive/current coverage without a maintained corpus and verification process.

## AI and workflow execution

Define `generate`, `embed`, and `health_check` interfaces with capabilities reported separately. Use local inference by default when configured and suitable; cloud is opt-in and visible in settings/policy. Apply timeouts, bounded concurrency, context/token budgets, cancellation, and clear unavailable states. Validate structured outputs and record provider/model/version without secrets or unnecessary legal text.

Version workflows and compose typed steps with explicit inputs/outputs, permission checks, retries, and human review checkpoints. Never execute arbitrary model-generated code or actions. Persist run state for safe resume and audit.

## Operations and delivery sequence

Add structured logs, request IDs, latency/error/queue metrics, and health checks. Apply quotas and resource caps to chat, uploads, parsing, and model calls. Make jobs idempotent; distinguish retryable from permanent errors. Paginate large lists and index common filters. Back up database and object storage and document restore procedures. Keep local development config separate from production secrets.

Recommended sequence: confirm workspace and deployment constraints; establish identity, scope, and API contracts; implement upload and processing status; add local model adapter and source-grounded assistant; then deliver research, review, comparisons, and workflows incrementally. Verify with actual hardware, source licenses, representative documents, and deployment conditions before making performance or coverage claims.

Open decisions: actual hardware/RAM; supported file formats; single-user vs multi-tenant operation; authentication/deployment target; legal-source access and terms; local model availability and measured quality; retention and residency needs. Do not describe proposed items as implemented or verified capabilities.
