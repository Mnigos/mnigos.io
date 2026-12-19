# ADR Format

ADRs live in `docs/decisions/` and use sequential numbering: `0001-kebab-title.md`, `0002-kebab-title.md` and so on.

Use the existing title style:

```md
# ADR NNNN: {Short title of the decision}
```

## Template

```md
# ADR NNNN: {Short title of the decision}

**Status:** Proposed
**Date:** YYYY-MM-DD

## Context

{What is happening, what constraints matter, and why this decision is needed.}

## Decision

{What we decided and why.}

## Consequences

{Non-obvious downstream effects, trade-offs and follow-up work.}

## Related

- `ARCHITECTURE.md`: {section}
- `AGENTS.md`: {section}
- ADR NNNN: {related decision}
```

## Rules

- Keep ADRs as short as the decision allows.
- New ADRs default to `Proposed` unless the user says the decision is accepted.
- Include `Context`, `Decision` and `Consequences` when the decision affects the module layout, a layer boundary, the build, the deploy or what the site publishes about the owner.
- Add `Options Considered` only when rejected alternatives are likely to be suggested again.
- Use concrete dates, commits, module and file names when they clarify scope.
- No em dashes or en dashes.

## Numbering

Scan `docs/decisions/*.md`, parse the leading number from names like `0001-kebab-title.md`, then increment the highest one by one.

## When To Offer An ADR

All three must be true:

1. **Hard to reverse**: changing the decision later has a meaningful cost.
2. **Surprising without context**: a future reader would wonder why the code is shaped this way.
3. **Real trade-off**: there were genuine alternatives and one was picked for specific reasons.

## What Qualifies

- The module layout or a layer boundary.
- Build and deploy choices with lock-in, such as Cloudflare Workers static assets or committed snapshots instead of build-time fetches.
- What the site may publish, such as which repositories or counts become public.
- Deliberate deviations from the obvious path, such as a first client script.
- Constraints not visible in code.
- Rejected alternatives that would otherwise come back.
