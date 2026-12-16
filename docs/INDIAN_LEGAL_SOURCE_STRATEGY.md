# Indian Legal Source Strategy

**Research checked:** 19 October 2026. **Status:** source and access assessment, not a legal opinion or confirmation of bulk reuse rights.

## Recommendation

Ship legal research first as an **outbound-link and user-directed lookup feature**. Show official portal links, let users open/search the portal, and let them add a document they are authorized to use. Store source URL, court/authority, case or instrument identifier, fetched/uploaded timestamp, publication/version date where supplied, and a checksum for user-provided copies. Label imported material as unverified until its court/authority and version are checked.

Do not launch automated crawling, bulk downloading, mirroring, corpus ingestion, or commercial redistribution based solely on public availability, free-to-use search interfaces, a working PDF URL, or the portal's being government-operated. The official materials reviewed describe discovery and access services, but the reviewed pages do not document a general public API or blanket bulk-reuse licence. That is a statement about the reviewed material, not proof that no separate API, data-sharing route, or permission exists. Before any automated connector, identify and document the applicable terms, permitted rate and fields, retention/display rules, copyright position, and written authorization or published licence from the responsible authority. Re-check these conditions before production and periodically thereafter.

## Official sources reviewed

| Source | Officially documented service | What the published source supports | Safe product use now |
|---|---|---|---|
| [India Code](https://www.indiacode.nic.in/) | Central and state legislation, rules, regulations, notifications and related instruments | Pages identify content as provided by government ministries/departments and disclose NIC site design. A state/UT disclaimer says state materials are exact reproductions of officially adopted PDFs and warns updating is continuous and may occur without notice. The reviewed pages do not grant a blanket machine-readable reuse licence. | Link to the instrument; retain the official URL and instrument identifiers; display its source date/status and a verification reminder. For local copies or indexing, obtain licence/permission clarity first and track amendment/correction history. |
| [Supreme Court of India website policies](https://www.sci.gov.in/website-policies/) and [Supreme Court information guide](https://www.sci.gov.in/faq-ready-reckoner-tips-for-obtaining-information-relating-to-supreme-court/) | Official information, judgment/order search and download, daily orders/proceedings, case status, and routes for certified copies/inspection | The policies say site information is for reference and not a legal document; users should verify against the relevant record/authority. The FAQ points users to search/download and certified-copy/inspection procedures. Neither reviewed page grants bulk reuse or describes a public case-law API. | Link out for lookup; for legal reliance, direct users to the court record and certified-copy process as appropriate. Do not represent an ordinary portal copy as certified. |
| [eCourts Judgment Search](https://judgments.ecourts.gov.in/) | The official about page describes a High Court judgment repository with free-text search and filters. | Search being free to a user establishes UI availability, not permission for automated collection or downstream republication. The reviewed page does not document a general API or a bulk corpus licence. | Link to searches and individual records. No unattended scraping, bypassing CAPTCHA/session controls, or mirroring. Ask eCommittee/NIC for a documented integration route and terms before any connector. |
| [eCourts services](https://ecourts.gov.in/ecourts2.0/) and [case-status portal](https://services.ecourts.gov.in/) | Court services including case status, orders/judgments, and case search; some workflows visibly use CAPTCHA. | The official portal says its information is not meant for legal evidence. Search and downloads for an individual user do not demonstrate bulk access rights. CAPTCHA/session controls must not be circumvented. | User-directed lookup and source links only. Avoid automated case-status polling and personal-data aggregation absent explicit authorization, documented terms, purpose limits, and privacy review. |
| [eGazette About Us](https://egazette.gov.in/(S(gvinankktnhq3d4dbxj3p2l2))/Aboutus.aspx) | Gazette notifications are uploaded by government printing presses and are accessible free of cost to the public. | The same page identifies the Controller of Publications as authorized publisher/custodian/seller and expressly references copyright, warning that infringement is an offence. “Free of cost” is not a redistribution licence. | Link to Gazette issue/notification and encourage verification of issue/part/section/date. No bulk copying or republication without clarifying rights with Department of Publication. |
| [Supreme Court NJDG disclaimer](https://scdg.sci.gov.in/scnjdg/) | Court statistics about institution, pendency and disposal, updated periodically | The disclaimer says data are aligned with open-data policy, are periodically updated and subject to verification/validation; it also disclaims liability. This is more encouraging for data access, but does not by itself specify a machine endpoint, refresh SLA, or all reuse conditions. | Potential later source for attributed aggregate statistics only after confirming the current open-data terms, download/API mechanism, update cadence, and allowed retention/use. Never treat statistics as a case-law corpus. |

### Interpretation limits

- Government hosting and public access do not automatically establish that every item on a portal is public domain or that all formats/metadata may be copied, transformed, or sold. Third-party, litigant, personal, editorial, translation, and compilation material may have distinct rights or restrictions.
- The Supreme Court and eCourts disclaimers are also a warning against presenting portal content as authoritative legal evidence. Axiom should surface the court/authority, date, identifier, official link, retrieval time, and any later verification state; never silently overwrite versions.
- This document makes no blanket claim about the copyright status of judicial opinions, statutes, headnotes, editorial work, or case metadata. Have Indian counsel assess the actual content and intended use, including copyright, privacy, court-specific rules, access restrictions, and intermediary/data-protection obligations.
- Do not infer a permission from a page that is crawlable, a robots directive, public-domain phrasing, or access without login. Robots rules and site technical behavior are not substitutes for a licence or API agreement.

## Implementation gates for a production connector

1. **Source registry:** record owner, official host, content class, jurisdiction, stable identifiers, discovery URL, access method, published terms/licence URL and version/date, permission evidence/contact, allowed purposes, attribution, update cadence, retention/deletion limits, personal/sensitive data handling, and last review date.
2. **Permission gate:** no production automated connector until the responsible authority's current terms explicitly cover the proposed method and use, or a written agreement/permission is recorded. If terms are silent or unclear, remain link-out/manual import only and obtain clarification.
3. **Integration design:** prefer an official API, downloadable open-data package, or approved feed. Respect quotas, authentication, caching restrictions, takedown/correction notices, and any retention rules. Do not evade CAPTCHAs, access controls, or rate limits.
4. **Provenance and freshness:** save source URL/identifier, court or publisher, publication date, retrieval timestamp, checksum, parser/indexer version, language, and supersession/correction relationships. Show stale/unknown status when refresh cannot be proven.
5. **Citation integrity:** cite only retrieved passages tied to a concrete source and location (paragraph/page/section); link the user to the official record. Preserve the original PDF/file and distinguish official text from Axiom summaries/translations. Require human verification for contested, consequential, or incomplete sources.
6. **Privacy and safety:** avoid bulk collection of litigant/party personal data; apply purpose limitation and access control; do not expose matter uploads or query terms to source providers unless the user is informed. Support removal/correction and audit source changes.
7. **Operational controls:** connector-specific allowlists, low configurable rate limits, backoff, circuit breakers, monitoring, kill switch, and logs without full judgment/document text. Do not let a failed refresh silently present old material as current.

## Evidence links

- India Code central portal: https://www.indiacode.nic.in/
- India Code state/UT disclaimer (example): https://www.indiacode.nic.in/disclaimer.jsp?abv=LD&col=123456789%2F2496
- India Code Copyright Act record: https://www.indiacode.nic.in/indiacode/handle/123456789/1367?view_type=browse
- Supreme Court website policies: https://www.sci.gov.in/website-policies/
- Supreme Court user guide: https://www.sci.gov.in/faq-ready-reckoner-tips-for-obtaining-information-relating-to-supreme-court/
- eCourts Judgment Search about page: https://judgments.ecourts.gov.in/pdfsearch/
- eCourts services portal: https://ecourts.gov.in/ecourts2.0/
- eCourts services FAQ: https://services.ecourts.gov.in/App/appfaq.html
- eGazette About Us: https://egazette.gov.in/(S(gvinankktnhq3d4dbxj3p2l2))/Aboutus.aspx
- Supreme Court NJDG disclaimer: https://scdg.sci.gov.in/scnjdg/

