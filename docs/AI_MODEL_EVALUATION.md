# AI Model and Indian Legal Data Evaluation

**Status:** design recommendation, not a performance report  
**Prepared:** 19 October 2026  
**Scope:** local Llama provider feasibility, retrieval, and official Indian legal-source integration for Axiom AI.

## Executive recommendation

Build a provider-neutral, retrieval-grounded AI layer and treat local Llama as a deployment option, not a known-working default. The prompt does not specify host hardware, concurrency, latency targets, or a candidate model/checkpoint. None has been installed or benchmarked here. Select a specific Llama checkpoint only after licensing review and evaluation on a representative, permissioned Indian-law corpus. Keep inference behind a model adapter so a local runtime can be replaced without changing product workflows.

For legal research, start with a source registry and user-triggered retrieval over authoritative primary materials: India Code for central and state legislation; Gazette notifications for amendments and commencement; Supreme Court and High Court official judgment repositories; and eCourts services for subordinate-court records where access and permitted reuse are established. The official eCourts material describes public search/access channels; it does not establish a stable public bulk-download API or blanket republication license. Do not scrape aggressively, bypass controls, or represent a search portal as a supported API. Begin with links and metadata where machine ingestion is not expressly supported; obtain permission or a suitable licensed corpus before bulk ingestion.

Every answer should distinguish retrieved text from model synthesis, provide paragraph/section/page pinpoint citations and direct source links, expose source date/version, and say when coverage is incomplete. No answer should invent citations or present generated output as legal advice or a court-authenticated document.

## Model path: local Llama

Meta currently lists Llama 4 Scout and Maverick in its official model access materials. Meta describes Scout as a mixture-of-experts model with 17B active and 109B total parameters and a 10M context window. Those are vendor-published specifications, not evidence that this project can run it on an unspecified machine. A long advertised context window does not remove the need to retrieve and cite the relevant passages, and should not be taken as a recommended application context size.

Llama is an open-weight family, not a single permissively licensed artifact. The exact checkpoint has its own model card, license, acceptable-use policy, and distribution/access conditions. Review those terms before bundling weights, offering hosted access, or redistributing derivatives. Do not assume the original 2023 LLaMA research release or Llama 2 terms apply to later Llama checkpoints.

### Recommended architecture

- Define an internal `ModelProvider` interface for chat/completions, structured extraction, embeddings (separate interface), health/readiness, and usage metadata. Do not couple product code to a specific local runner.
- Make endpoint, model/checkpoint identifier, quantization, context limit, generation settings, and license review status explicit deployment configuration. Never silently download or select weights at first run.
- Run the inference service separately from the web/API process. Support local/on-prem deployment as a deployment profile; ensure documents are not sent to external model providers unless the workspace administrator explicitly configures one and the UI discloses it.
- Use retrieval-augmented generation (RAG): parse and normalize a document, retain original page/paragraph coordinates, split into addressable passages, retrieve a bounded set, then generate with those passages only. Store source ID, version, URL, retrieval timestamp, and text offsets with every chunk/citation.
- Require structured output for legal tasks and validate it server-side. Keep source quotations short and traceable; never convert a model's confidence into a claim of legal correctness.
- Treat user documents and retrieved text as untrusted input. Defend against prompt injection; model instructions must not allow content inside a judgment, pleading, email, or uploaded document to change system policy or cause tool actions.
- Store model and prompt version with each generated artifact so work can be reproduced. Provide a review/edit workflow and an explicit “not found in sources” outcome.

### Selection and evaluation gate

No hardware inventory, throughput test, latency test, quality benchmark, or install was performed for this note. Before selecting a default, record the deployment CPU/GPU, accelerator memory, system memory, storage, operating system, expected simultaneous users, target latency, and privacy boundary. Test at least one eligible Llama candidate at intended quantization/runtime on a fixed evaluation set containing Indian legal research questions, statute versioning, bilingual/OCR documents if supported, citation pinpointing, and abstention when evidence is missing. Have Indian legal reviewers score factual support, citation correctness, omissions, and unsafe overstatement. Report measured results with the exact hardware, model hash, runtime, quantization, prompts, corpus snapshot, and evaluation set; do not publish unsupported comparative claims.

## Indian legal source plan

| Source | Recommended role | Integration constraint |
|---|---|---|
| [India Code](https://www.indiacode.nic.in/) | Primary lookup for central and state Acts, rules, regulations, and associated document metadata | Content pages identify content as supplied by ministries/departments. The research did not find an official bulk API or blanket reuse license. Preserve official links and source metadata; verify consolidation/commencement against Gazette notifications. |
| [eCourts services](https://ecourts.gov.in/) and [Judgment Search](https://judgments.ecourts.gov.in/) | Case status, orders, and judgment discovery across supported courts | Department of Justice describes citizen-facing portals/search and available judgments. This does not guarantee API access, full corpus coverage, timeliness, or republication permission. Prefer links/manual user search until an official integration contract or authorization exists. |
| [Supreme Court of India](https://www.sci.gov.in/) | Supreme Court judgments, orders, and official case information | Link to official pages and capture case number, bench/date, document URL, and retrieval date. Validate document identity and version; do not imply that all historical material is machine-readable or available through an API. |
| High Court official sites | High Court judgments and orders | Each court/site can differ in search, metadata, formats, access rules, and update cadence. Use court-specific connectors only after review; show court/source and retrieval date. |
| [National Judicial Data Grid](https://njdg.ecourts.gov.in/) | Aggregate case statistics and supported case metadata | Treat as a separate data product from judgment text. Confirm the particular data access, permitted use, update cadence, and coverage before importing. |
| Gazette of India / state gazettes | Authoritative amendment, notification, and commencement verification | Capture publication date, issuing authority, Gazette/notification number, effective date, and affected provision. Use this to avoid presenting an older consolidation as current law. |

The Department of Justice describes judgments/orders as available through eCourts, High Court sites and the Supreme Court site, and describes a Judgment Search portal with free-text search. This supports a discovery/link-out path; it does **not** by itself grant bulk downloading, commercial reuse, or an API contract. Confirm terms and permissions before copying or indexing source collections.

### Source record and citation contract

For every ingested or linked source, persist at minimum:

- `source_id`, issuing court/authority, jurisdiction, document type, title/case number, decision or enactment date;
- official canonical URL, retrieval timestamp, original file checksum, language, and ingestion method/permission basis;
- law version / Gazette number / amendment and commencement metadata where applicable;
- page, paragraph, section, schedule, or clause coordinates used for citations;
- coverage state (`current`, `historical`, `partial`, `not_verified`) and last checked date.

Render citations as links with pinpoint references, e.g. court, case number, decision date and paragraph; or Act title, section, version/commencement note and source link. Preserve the source document unchanged and link any extracted/OCR text to its page coordinates. Mark OCR as machine-extracted and expose low-confidence pages for review.

## Privacy, security, and legal workflow controls

Legal workspaces can contain privileged or sensitive client information. Keep tenant/document-level authorization in the retrieval query itself, not only in the UI. Encrypt stored documents and indexes, log access and exports, apply retention/deletion controls, and make external data transfers administrator-visible. Avoid sending confidential documents to third parties by default.

The Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 are relevant to personal-data handling. The Rules' Gazette text uses phased commencement: Rules 1, 2 and 17–21 commence on publication; Rule 4 one year after publication; and Rules 3, 5–16, 22–23 eighteen months after publication. Implement a configurable compliance checklist and have Indian counsel confirm applicability, commencement, exceptions, and operational obligations for the product's actual deployment. This document is engineering guidance, not a legal opinion.

Legal research features should be assistive: require a human professional to verify authorities and review generated drafts before filing, service, client advice, or other consequential action. Do not auto-file or send legal communications based solely on model output.

## Delivery sequence

1. Ship provider interface, user-uploaded document analysis, and citations to the user's own files; test tenant isolation before indexing workspace content.
2. Add external source registry and link-out search for official sources, with clear coverage/update metadata.
3. Obtain permission or a suitable licensed dataset and document its terms, scope, update cadence, correction process, and takedown route before bulk ingestion.
4. Add a version-aware legal corpus and retrieval only for the source collections with documented rights and quality checks.
5. Evaluate Llama locally against the fixed legal task suite on declared hardware. Set release thresholds with legal reviewers; record limitations and abstention behavior.

## Official references checked

- Meta, [Llama model access and listed Llama 4 models](https://ai.meta.com/resources/models-and-libraries/llama-downloads/).
- Meta, [Llama 4 model announcement and vendor specifications](https://ai.meta.com/blog/llama-4-multimodal-intelligence/).
- Meta, [Llama licenses](https://ai.meta.com/llama/license/) and [Acceptable Use Policy](https://ai.meta.com/llama/use-policy). Confirm the license accompanying the exact selected model artifact; a family-level webpage is not a substitute for that review.
- Government of India, Department of Justice, [eCourts digital records and Judgment Search information](https://www.doj.gov.in/static/uploads/2026/02/7d06f171d48ad0fb456482d62f3cb449.pdf).
- [India Code](https://www.indiacode.nic.in/), including its official-source metadata identifying ministry/department content providers.
- MeitY, [Digital Personal Data Protection Rules, 2025 Gazette notification](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf).
