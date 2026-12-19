---
name: domain-model
description: Stress-tests plans against the mnigos.io modules, layers, ADRs, product docs and code reality. Use when adding a module, moving logic between domain, infrastructure, presentation and content, naming or renaming a concept, or checking a plan against the module layout.
---

# Domain Model

Use this skill to sharpen structure and naming before implementation.

## Sources

Read what the topic needs:

- `AGENTS.md` for the boundaries, the file role table and the code rules
- `ARCHITECTURE.md` for the module map and the build-time data flow
- `docs/decisions/*.md`, ADR 0001 above all
- `PRODUCT.md` and `DESIGN.md` when what a visitor sees matters (decisions there are final)
- The existing modules and at least 3 similar files before proposing a folder or boundary change

Use [ADR-FORMAT.md](./ADR-FORMAT.md) for ADRs.

## Flow

1. Identify the affected modules (`site`, `blog`, `contributions`, `link-preview`, `profile`, `rigtch`, `uses`, `work`) and which one owns the behavior.
2. Check ADRs and `ARCHITECTURE.md` for existing ownership and decisions.
3. Compare the plan with the current code and the product docs, and call out conflicts between them.
4. When the user asks to brainstorm or push back, stay analysis-only until they say to proceed.
5. Ask one sharp question at a time, only when code and docs cannot answer it.
6. Propose one name for a vague or overloaded term and use it in code, copy and docs alike.
7. Recommend `adr-authoring` only when the decision is hard to reverse, surprising without context and based on a real trade-off.

## mnigos.io Boundaries

The site is one static Astro package; there are no workspaces, no client framework and no `application/` layer (ADR 0001). Code lives in `src/modules/<module>/` with only the layers it needs, and `mnigos/layer-direction` enforces the direction:

- `domain/`: pure TypeScript and Zod schemas with their inferred types, helpers and constants. No Astro, `astro:*`, Node, GitHub, rendering or env imports, and nothing from another layer. Another module's `domain/` is fine.
- `content/`: typed content data, checked against a domain schema with `satisfies z.input<typeof schema>` and parsed once. It imports only `domain/` and other `content/` files.
- `infrastructure/`: build-time reads of the outside world: `astro:content`, `fetch`, files and the committed `*.snapshot.json` files, as clients, queries and repositories. It never imports `presentation/`.
- `presentation/`: `.astro` components, endpoint handlers, render helpers and the one client script (ADR 0002). It may import every other layer.
- `src/pages/` holds thin route files that render or re-export a module component or handler.

## Rules

- Prefer the current layout over generic DDD examples; there are no services, ports, events or repositories that hide a database here.
- Apply structure only to the module whose ownership changes; do not reshape untouched modules.
- A module may import another module's files directly; there is no index file.
- Snapshots are infrastructure data that the refresh script writes; content files hold what the owner approved by hand.
- Do not create ADRs, tickets, commits or comments unless the user asks.
