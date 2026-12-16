# Axiom AI Design System

**Status:** Initial design recommendation derived from the Axiom AI master build prompt. This is not a completed UI audit or implementation record. Tokens and patterns are proposals to validate during implementation.

## Principles and identity

- Put legal work, reading, writing, evidence, and comparison ahead of promotional visuals.
- Use a calm, precise interface suited to long professional sessions.
- Distinguish generated content from source material; make citations inspectable.
- Keep the active workspace, matter, and document scope visible when they affect results.
- Keep common actions direct and expose advanced controls progressively.
- Provide keyboard operation, visible focus, readable contrast, and responsive reflow.

Create an original Axiom wordmark and simple geometric “A”/axiom motif. Do not reuse Harvey marks, screenshots, or proprietary assets. The working interface should be a focused legal workbench with a warm neutral canvas, ink-like text, and restrained blue/teal actions. Avoid generic AI gradients and decorative imagery in the work area.

## Proposed semantic tokens

| Token | Light theme proposal | Purpose |
|---|---|---|
| `canvas` | `#F6F5F2` | Main background |
| `surface` | `#FFFFFF` | Panels and menus |
| `surface-muted` | `#F0EFEB` | Secondary panels and selected rows |
| `text-primary` | `#202522` | Main content |
| `text-secondary` | `#626A66` | Supporting labels |
| `border` | `#E2E3DE` | Dividers and outlines |
| `accent` | `#23675F` | Primary actions and links |
| `accent-hover` | `#1B554F` | Hover/pressed accent |
| `focus` | `#2476A8` | Keyboard focus ring |
| `success` | `#28734D` | Success state |
| `warning` | `#946100` | Caution/pending review |
| `danger` | `#A63F3B` | Errors/destructive actions |

These values are starting points, not validated accessibility claims. Check WCAG 2.2 AA contrast for rendered components. Add dark theme only after semantic tokens are established; do not mechanically invert colors.

## Typography, spacing, and layout

- UI: system sans stack (Inter if bundled and licensed, otherwise platform system sans); legal text: readable serif option such as Georgia, with adjustable zoom.
- Suggested type sizes: 12 px metadata, 14 px compact controls, 16 px body, 20 px section heading, 24 px page heading, 30 px onboarding display. Body line height 1.45–1.6; use tabular numerals for dates and amounts.
- Spacing uses a 4 px base: 4, 8, 12, 16, 24, 32, 40, 48.
- Desktop shell proposal: collapsible navigation at 248 px expanded / 64 px collapsed, fluid work area, optional contextual inspector. Cap long-form reading near 80–90 characters per line.
- Tablet: collapse navigation to rail or drawer; stack inspectors based on task. Mobile: prioritize search, conversations, reading, and review; use a single column. Complex workflow authoring may be desktop-optimized.
- Group panels with spacing and subtle borders; avoid repeatedly nested cards.

## Information architecture

Primary navigation proposal: Home (recent matters and saved work), Assistant (conversations and scoped knowledge), Matters (workspaces and activity), Vault (documents and processing), Research (legal sources), Contracts (review/comparison/playbooks), Workflows (templates and runs), and Knowledge (governed repositories). Put global search, help, notifications, and profile/settings in the shell header or user menu. Gate administration and analytics by permission. Keep the active workspace/matter selector visible.

## Component patterns

- Buttons: one primary filled accent action per view; outlined/quiet secondary actions; red only for destructive actions. Define disabled, loading, hover, pressed, and focus states.
- Inputs: persistent labels, inline help, associated validation, and clear required/optional status.
- Navigation: selected state uses icon/text plus an accent indicator; never rely on color alone.
- Tables: expose sort state, discoverable row actions, pagination/virtualization for large sets, and accessible compact alternatives.
- Dialogs/menus: manage focus, close on Escape, return focus to the trigger, and confirm destructive actions.
- Status badges: include text and/or icon with color (Processing, Ready, Needs review, Failed).
- Feedback: transient notices for completed actions; persistent inline errors when user action is needed. Preserve user text after retryable failures.
- Uploads: show supported types/limits, progress, processing state, and retryable errors; do not imply ingestion completed early.

## Legal and AI-specific patterns

- Visually separate prompt, generated answer, quoted source excerpts, and citations.
- Citation links open a source inspector with title, jurisdiction/provider, passage, and retrieval metadata where available. Do not call a citation verified unless verification succeeded.
- Mark generated drafts as drafts. Keep source links when copying/exporting where feasible.
- Contract review uses a stable document/findings split view; each finding identifies location and review status without implying legal certainty.
- Comparison marks additions/deletions with text labels and accessible colors.
- Workflow execution shows current step, inputs, outputs, and human review gates.

## States, behavior, and accessibility

Define loading, empty, populated, partial, error, permission-denied, and stale/offline states as applicable. Empty states explain next steps; errors explain recovery. Use short 120–180 ms transitions and respect `prefers-reduced-motion`; avoid decorative delay or animation of legal text.

Target WCAG 2.2 AA, subject to actual verification. All controls need accessible names, logical focus, visible focus, and keyboard operation. Do not communicate state by color alone. Support browser zoom and narrow reflow without page-level horizontal scrolling except for intentional data regions. Announce asynchronous updates to assistive technology without repeated interruption. Preserve meaningful heading structure and adjustable legal text.

## Implementation notes

Define CSS custom properties and semantic component variants; centralize icons and typography. Validate the tokens and shell widths against assistant, Vault table, document review, and mobile conversation screens. This document does not claim any UI has been implemented or tested.
