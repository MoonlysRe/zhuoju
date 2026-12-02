# AI Local Candidate And Draft Contract

Date: 2026-11-23

## Product Goal

The AI assistant must produce trustworthy local replacements and complete draft variants from the same effective creation context.

Local candidates and drafts have different edit scopes:

- A local candidate may only change the resolved editable range in one line.
- A draft may change any unlocked character in any line.
- A draft must return the complete poem, including a filled blank line.
- Locked characters and positions are never editable.
- Creation brief, answered questions, selected direction, skeleton, interpretations, form, rhyme book, and valid materials must inform both modes.

## Non-Negotiable Constraints

- AI never writes directly into the user's poem.
- Adoption always requires an explicit user click.
- Locked characters must remain byte-for-byte identical at the same positions.
- Every final line must satisfy the selected form and line length.
- `mustInclude` values must occur verbatim.
- `forbidden` values must not occur.
- Meter and rhyme warnings remain visible and do not block adoption, but cannot be described as compliant.
- AI associations remain labelled as AI associations.
- Semantic uncertainty, omitted materials, and unresolved conflicts must remain visible.

## Hard vs Soft Constraints

Hard constraints:

- Locked ranges.
- Form line count and line length.
- `mustInclude` and `forbidden`.
- Local candidate range.
- Selected rhyme book metadata.

Soft constraints:

- Existing unlocked poem text.
- Existing line order and imagery.
- Selected direction, answers, skeleton, interpretations, and materials.

Existing unlocked text is preserved when it remains useful. It may be rewritten when required to improve semantic coherence, rhyme, meter, repetition, or completion.

## Local Candidate Contract

The frontend resolves an editable range before calling AI:

1. Use the user's selection when it contains at least one editable character.
2. If the selection is entirely locked, choose the nearest editable segment.
3. Show the effective range before generation.
4. If no editable character exists in the line, make no AI request.

The AI returns exactly eight unique candidates:

- Four safe.
- Two novel.
- Two contrarian.

Each candidate must:

- Have the same length as the effective range.
- Preserve every locked character inside that range.
- Change nothing outside the effective range.
- Explain how it connects to the current line, neighboring lines, selected direction, and skeleton.
- Avoid rejected routes where another valid direction remains available.

The UI must show:

- Effective candidate range.
- Original text and proposed text.
- Changed positions.
- Hard-constraint result.
- Meter and rhyme warnings.
- Explicit adopt and reduce-direction actions.

## Draft Contract

A draft is a complete four-line or eight-line proposal.

The AI may rewrite unlocked characters in all lines. The current poem is a strong reference, not an immutable template.

Each of the three variants must:

- Contain the exact required line count and line length.
- Preserve every lock at its original line and character position.
- Obey `mustInclude` and `forbidden`.
- Use the selected brief, answers, direction, skeleton, interpretations, and effective materials.
- Provide a rationale that names the main strategy and major changed lines.
- Differ materially from the other two variants.

The UI must:

- Compare every proposed line with the current line.
- Mark unchanged, completed, and rewritten lines.
- Show the locked segments separately.
- Show the rationale and constraint status.
- Require line-by-line adoption.

## Effective Context Visibility

Before every AI call, the assistant must display a compact effective-context summary:

- Edit mode: local range or whole draft.
- Exact editable or locked ranges.
- Answered questions in use.
- Selected direction.
- Skeleton slot count.
- Included material count.
- Omitted material count and reason.
- Relevant conflict warnings.

The UI must not claim that all visible materials were sent when the snapshot applies a cap.

## Current Status

Implemented:

- Local and draft actions require explicit user clicks.
- Selection normalization and character/word/line levels exist.
- Fully locked selections resolve to the nearest editable range.
- Fully locked lines do not call AI.
- Local requests include current text, neighboring lines, locks, constraints, route avoidance, and creation context.
- The backend enforces exact local length, locks, must-include, and forbidden checks.
- Invalid local candidates are hidden; near candidates require explicit expansion.
- Draft requests include complete current lines, all locks, constraints, and creation context.
- Draft output requires three unique safe/novel/contrarian variants.
- Draft output validates form layout, must-include, forbidden, and locks.
- Local candidates and draft lines are adopted only after explicit clicks.
- Requests can be cancelled and report elapsed time.

Not implemented:

- A shared compiled effective-context packet for both modes.
- An explicit edit-policy field in API requests.
- Per-result meter and rhyme validation.
- Character-level and line-level visual diffs.
- Material inclusion and omission disclosure.
- Detection of conflicts among brief, answers, direction, and skeleton.
- Candidate failure responses that explain why no valid replacement exists.
- Draft rationales tied to deterministic changed-line metadata.
