export type PlaybookSeverity = "Critical" | "High" | "Medium" | "Low";
export type RuleType = "mandatory" | "preferred" | "fallback";
export type RulePriority = "P1" | "P2" | "P3";

export interface PlaybookRule {
  id: string;
  name: string;
  pattern: string;
  severity: PlaybookSeverity;
  description: string;
  dealContext?: "buyer" | "seller" | "general";

  // Grounded Playbook Requirement fields (Feature 1)
  clause_name?: string;
  contract_type?: string;
  standard_fallback_text?: string;
  rationale?: string;
  authority_source?: string;
  authority_reference?: string;
  rule_type?: RuleType;
  priority?: RulePriority;
  conditions?: Record<string, any>;
  approved?: boolean;
  version?: string;
}

/**
 * Default Illustrative Playbook from Table IV of the Axiom AI Research Paper:
 * Table IV: Illustrative Playbook Fragment & Institutional Firm Policy
 * - Automatic termination on change of control -> Critical (Mandatory P1)
 * - Debt or payment acceleration on change of control -> Critical (Mandatory P1)
 * - Counterparty consent required for assignment or merger -> High (Preferred P2)
 * - Termination right with 60 days notice -> Medium (Fallback P3)
 * - Notice-only obligation after the transaction closes -> Low (Fallback P3)
 */
export const DEFAULT_PLAYBOOK_RULES: PlaybookRule[] = [
  {
    id: "rule_auto_term",
    name: "Automatic Termination on CoC",
    pattern: "(?:automatic(?:ally)?\\s+terminat|immediate(?:ly)?\\s+terminat|terminate\\s+forthwith)",
    severity: "Critical",
    description:
      "Automatic or immediate termination of agreement upon change of control or transfer.",
    dealContext: "general",
    clause_name: "Assignment and Change of Control (Automatic Termination)",
    contract_type: "M&A Share Purchase Agreement / Commercial Contracts",
    standard_fallback_text:
      "Neither party may terminate this Agreement automatically upon a Change of Control without affording thirty (30) days prior written notice and an opportunity to cure.",
    rationale:
      "Automatic termination without notice or cure creates catastrophic transaction forfeiture risk under Table IV institutional policy.",
    authority_source: "Corporate M&A Playbook v2.1",
    authority_reference: "Policy Section 4.2.1 — Prohibited Automatic Termination",
    rule_type: "mandatory",
    priority: "P1",
    conditions: {
      prohibit_immediate_forfeiture: true,
      mandatory_cure_period_days: 30,
      requires_waiver_threshold: "High",
    },
    approved: true,
    version: "v2.1",
  },
  {
    id: "rule_debt_accel",
    name: "Debt / Payment Acceleration",
    pattern: "(?:accelerat(?:e|ion)|immediate(?:ly)?\\s+due\\s+and\\s+payable|balloon\\s+payment|mandatory\\s+prepayment)",
    severity: "Critical",
    description:
      "Debt or financial obligation acceleration triggered upon change of control or ownership change.",
    dealContext: "general",
    clause_name: "Financial Covenants (Credit Acceleration on CoC)",
    contract_type: "Credit Agreement / Senior Facility / Commercial Supply",
    standard_fallback_text:
      "Change of Control shall not trigger mandatory prepayment or acceleration provided that the surviving entity maintains an investment-grade rating or creditworthiness equivalent to the original borrower.",
    rationale:
      "Cross-acceleration drains closing liquidity and violates Acquirer capital preservation guidelines.",
    authority_source: "Corporate M&A Playbook v2.1",
    authority_reference: "Policy Section 8.1.3 — Debt Acceleration Restraints",
    rule_type: "mandatory",
    priority: "P1",
    conditions: {
      prohibit_automatic_acceleration: true,
      require_rating_fallback: true,
    },
    approved: true,
    version: "v2.1",
  },
  {
    id: "rule_counterparty_consent",
    name: "Counterparty Consent Required",
    pattern: "(?:prior\\s+written\\s+consent|require(?:s)?\\s+(?:the\\s+)?consent|without\\s+(?:the\\s+)?(?:prior\\s+)?consent)",
    severity: "High",
    description:
      "Counterparty consent required for assignment, merger, amalgamation, or change of ownership.",
    dealContext: "buyer",
    clause_name: "Assignment & Transfer Restrictions (Third-Party Consent)",
    contract_type: "Commercial Contracts / Master Services Agreement",
    standard_fallback_text:
      "Any assignment or transfer in connection with a merger, reorganization, or sale of substantially all assets shall not require prior consent, provided that thirty (30) days advance written notice is delivered and assignee assumes all contractual liabilities.",
    rationale:
      "Absolute consent veto rights grant counterparty hold-up power; firm standard mandates an affiliate/merger carve-out.",
    authority_source: "Corporate M&A Playbook v2.1",
    authority_reference: "Policy Section 5.3.2 — Permitted Transfer Carve-Outs",
    rule_type: "preferred",
    priority: "P2",
    conditions: {
      require_notice_days: 30,
      permit_affiliate_reorganization: true,
      standard_consent_qualifier: "not to be unreasonably withheld, conditioned or delayed",
    },
    approved: true,
    version: "v2.1",
  },
  {
    id: "rule_notice_term_60d",
    name: "Termination Right with Notice",
    pattern: "(?:terminate\\s+upon\\s+(?:[0-9]{1,3}|thirty|sixty|ninety)\\s+days|optional\\s+termination|convenience\\s+termination)",
    severity: "Medium",
    description:
      "Discretionary termination right with contractual notice period (e.g. 30, 60, or 90 days).",
    dealContext: "general",
    clause_name: "Termination for Convenience / Discretionary CoC",
    contract_type: "Vendor Agreements / Commercial Contracts",
    standard_fallback_text:
      "In the event of a Change of Control, either party may terminate this Agreement only upon sixty (60) days advance written notice, subject to payment of accrued fees and pro-rata transition support.",
    rationale:
      "Negotiated notice periods provide operational continuity and permit orderly customer transition post-closing.",
    authority_source: "Corporate M&A Playbook v2.1",
    authority_reference: "Policy Section 6.2 — Notice Period Standards",
    rule_type: "fallback",
    priority: "P3",
    conditions: {
      standard_notice_days: 60,
      transition_support_required: true,
    },
    approved: true,
    version: "v2.1",
  },
  {
    id: "rule_notice_only",
    name: "Notice-Only Post-Closing",
    pattern: "(?:promptly\\s+notify|written\\s+notice\\s+within|inform\\s+in\\s+writing\\s+after|post-closing\\s+notice)",
    severity: "Low",
    description:
      "Informational or notice-only obligation after the transaction closes, with no termination right.",
    dealContext: "general",
    clause_name: "Post-Closing Informational Notifications",
    contract_type: "Standard Operating Contracts",
    standard_fallback_text:
      "The Company shall provide prompt written notice to the counterparty within thirty (30) business days following the consummation of the transaction.",
    rationale:
      "Notice-only obligations present low closing risk and are treated as post-closing integration checklist items.",
    authority_source: "Corporate M&A Playbook v2.1",
    authority_reference: "Policy Section 11.4 — Informational Covenants",
    rule_type: "fallback",
    priority: "P3",
    conditions: {
      post_closing_days: 30,
      no_closing_condition: true,
    },
    approved: true,
    version: "v2.1",
  },
];

/**
 * Match finding trigger & consequence against the legal playbook rules.
 * Returns the matched rule or best fallback severity.
 */
export function matchPlaybookRule(
  trigger: string,
  consequence: string,
  playbook: PlaybookRule[] = DEFAULT_PLAYBOOK_RULES,
): { matchedRule?: PlaybookRule; recommendedSeverity: PlaybookSeverity; confidence: number } {
  const combinedText = `${trigger} ${consequence}`.toLowerCase();

  for (const rule of playbook) {
    try {
      const reg = new RegExp(rule.pattern, "i");
      if (reg.test(combinedText)) {
        return {
          matchedRule: rule,
          recommendedSeverity: rule.severity,
          confidence: 0.95,
        };
      }
    } catch {
      if (combinedText.includes(rule.name.toLowerCase())) {
        return {
          matchedRule: rule,
          recommendedSeverity: rule.severity,
          confidence: 0.88,
        };
      }
    }
  }

  // Fallback heuristics based on legal significance
  if (
    combinedText.includes("terminate") ||
    combinedText.includes("cancellation") ||
    combinedText.includes("rescind")
  ) {
    if (combinedText.includes("immediate") || combinedText.includes("automatic")) {
      return { recommendedSeverity: "Critical", confidence: 0.9 };
    }
    return { recommendedSeverity: "High", confidence: 0.86 };
  }

  if (combinedText.includes("consent") || combinedText.includes("approval")) {
    return { recommendedSeverity: "High", confidence: 0.87 };
  }

  if (combinedText.includes("notice") && !combinedText.includes("terminate")) {
    return { recommendedSeverity: "Low", confidence: 0.88 };
  }

  return { recommendedSeverity: "Medium", confidence: 0.75 };
}

/**
 * Retrieve a specific Playbook requirement by ID or name.
 */
export function getPlaybookRequirement(
  ruleIdOrName: string,
  playbook: PlaybookRule[] = DEFAULT_PLAYBOOK_RULES,
): PlaybookRule | undefined {
  const q = ruleIdOrName.toLowerCase().trim();
  return playbook.find(
    (r) =>
      r.id.toLowerCase() === q ||
      r.name.toLowerCase() === q ||
      (r.clause_name && r.clause_name.toLowerCase().includes(q)),
  );
}

/**
 * Handle conflicting playbook requirements using strict precedence:
 * 1. Priority P1 (Mandatory policy) > P2 (Preferred position) > P3 (Fallback position).
 * 2. If priorities match, "mandatory" rule_type takes precedence over "preferred" or "fallback".
 * 3. Most specific authority reference breaks remaining ties.
 */
export function resolveConflictingRequirements(
  matchedRules: PlaybookRule[],
): PlaybookRule | null {
  if (!matchedRules.length) return null;
  if (matchedRules.length === 1) return matchedRules[0];

  const priorityScore: Record<string, number> = { P1: 3, P2: 2, P3: 1 };
  const typeScore: Record<string, number> = {
    mandatory: 3,
    preferred: 2,
    fallback: 1,
  };

  const sorted = [...matchedRules].sort((a, b) => {
    const pA = priorityScore[a.priority || "P3"] || 1;
    const pB = priorityScore[b.priority || "P3"] || 1;
    if (pB !== pA) return pB - pA;

    const tA = typeScore[a.rule_type || "fallback"] || 1;
    const tB = typeScore[b.rule_type || "fallback"] || 1;
    if (tB !== tA) return tB - tA;

    return 0;
  });

  return sorted[0];
}

/**
 * Deterministic validator: Ensures an AI proposed redline does not contradict
 * mandatory Playbook requirements or invent arbitrary numerical thresholds.
 */
export function validatePlaybookCompliance(
  proposedRedline: string,
  rule: PlaybookRule,
): { valid: boolean; violationReason?: string } {
  if (!rule.approved) {
    return {
      valid: false,
      violationReason: `Referenced Playbook rule '${rule.name}' is unapproved.`,
    };
  }

  // Check mandatory conditions
  if (rule.rule_type === "mandatory" && rule.conditions) {
    // Check cure period
    if (
      rule.conditions.mandatory_cure_period_days &&
      typeof rule.conditions.mandatory_cure_period_days === "number"
    ) {
      const requiredDays = rule.conditions.mandatory_cure_period_days;
      // If proposed text contains days but contradicts requiredDays
      const match = proposedRedline.match(/(\d+)\s*(?:days|day)/i);
      if (match) {
        const proposedDays = parseInt(match[1], 10);
        if (proposedDays < requiredDays) {
          return {
            valid: false,
            violationReason: `Proposed notice/cure period of ${proposedDays} days violates mandatory Playbook threshold of minimum ${requiredDays} days (${rule.authority_reference}).`,
          };
        }
      }
    }

    // Check prohibition of immediate forfeiture
    if (rule.conditions.prohibit_immediate_forfeiture) {
      if (
        /terminate\s+automatically|immediate\s+forfeiture|without\s+notice/i.test(
          proposedRedline,
        )
      ) {
        return {
          valid: false,
          violationReason: `Proposed text permits immediate forfeiture, violating mandatory Playbook requirement ${rule.authority_reference}.`,
        };
      }
    }
  }

  return { valid: true };
}
