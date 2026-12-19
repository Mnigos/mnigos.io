---
name: adr-authoring
description: Creates or updates mnigos.io architecture decision records under docs/decisions. Use when the user asks for an ADR, decision record or architecture decision, or when domain-model work produces a hard-to-reverse trade-off.
---

# ADR Authoring

Use ADRs for durable decisions about how the site is built, not for routine implementation notes.

## Related Skills

- Use `domain-model` first for module ownership, layer boundaries and naming.
- Use `.agents/skills/domain-model/ADR-FORMAT.md` for the format.

## When An ADR Qualifies

Create or update an ADR only when all are true:

- The decision is hard to reverse.
- The decision would be surprising without context.
- The decision involved a real trade-off.

## Flow

1. Read the existing ADRs in `docs/decisions`.
2. Read `.agents/skills/domain-model/ADR-FORMAT.md`.
3. Read `ARCHITECTURE.md`, `PRODUCT.md` and the code the decision touches.
4. Choose the next number by scanning `docs/decisions/*.md` for the highest leading number.
5. Name the file `docs/decisions/NNNN-short-slug.md`.
6. Match the existing style: title, status, date, context, decision, consequences and related links.
7. Mark a new ADR `Proposed` unless the user says it is accepted.
8. Add it to the decision records list at the end of `ARCHITECTURE.md`.

## Rules

- Keep ADRs short but complete enough for a future agent to understand why.
- Record rejected alternatives when they would otherwise be suggested again, such as a monorepo or a client framework (ADR 0001).
- Include concrete dates, PRs and affected modules when they clarify scope.
- Use `docs/decisions`, not `docs/adr`.
- Decisions recorded in `PRODUCT.md` and `DESIGN.md` are final; an ADR may cite them but never reopens them.
- No em dashes or en dashes.
- Do not create tickets from an ADR or commit it unless asked.
