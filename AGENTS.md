# mnigos.io agent rules

Igor Makowski's personal site and blog: a static Astro 7 site with MDX posts, Tailwind 4 and Bun, one package at the repository root; oxlint and oxfmt through Ultracite, Vitest for unit tests. Map: `ARCHITECTURE.md`. Decisions: `docs/decisions`. Design context for UI work: `PRODUCT.md` (who the site is for), `DESIGN.md` (the approved look) and `.impeccable/design.json` (its machine-readable sidecar: tonal ramps, motion, breakpoints and component snippets), read by the impeccable skill. Repo skills live in `.agents/skills/` (see Skills).

## Must

- Commit only when asked. Conventional commits (commitlint runs in the `commit-msg` hook); never `--no-verify`. No AI attribution anywhere: no `Co-Authored-By`, no "Generated with".
- Bun only: `bun install`, `bun run <script>`, `bunx`. Never npm, yarn or pnpm.
- Do not start a dev server; assume one is running.
- This repository is public. Nothing from `mockups/`, no personal brand material and no content the owner has not approved is ever committed. No secrets, tokens or `.env` files.

## Before Editing

- Before creating or editing a file, read the matching skill, at least 3 similar files, and the implementation or types of any imported dependency you are unsure of.
- Live repo patterns beat examples and assumptions. Reading similar files never replaces the skill.

## Commands

| Command                  | What it does                                                                    |
| ------------------------ | ------------------------------------------------------------------------------- |
| `bun run dev`            | Astro dev server at `localhost:4321`                                            |
| `bun run build`          | Static build into `dist/`                                                       |
| `bun run typecheck`      | `astro check`, covering `tooling/` and `.github/scripts/` too                   |
| `bun run check`          | Ultracite (oxlint and oxfmt), then `scripts/check-files.ts`                     |
| `bun run check:fix`      | Ultracite fixes, unsafe ones included                                           |
| `bun run test`           | Vitest, every `*.spec.ts` in `src/`, `tooling/`, `scripts/`, `.github/scripts/` |
| `bun run skills:install` | Restores the third-party skills in `skills-lock.json`                           |

## Boundaries

- Code lives in `src/modules/<module>/`, a kebab-case folder that holds files only inside its layer folders (lint-enforced):
  - `domain/`: pure TypeScript and Zod. No Astro, `astro:*`, `@astrojs/*`, Node, `@octokit/*`, `@resvg/*`, `satori` or `@t3-oss/env-core` import, and nothing from another layer; another module's `domain/` is fine.
  - `content/`: typed content data. Imports only `domain/` and `content/`.
  - `infrastructure/`: reads the outside world at build time: `astro:content`, `fetch`, files. Imports nothing from `presentation/`.
  - `presentation/`: `.astro` components and pages, endpoint handlers. May import every layer.
  - The direction is lint-enforced by `mnigos/layer-direction`; specs are exempt.
- Every lintable file under `src/` sits in a module layer, except the files Astro places itself: `src/content.config.ts` with its spec, the route files in `src/pages/` and any `*.d.ts`. (lint-enforced)
- A module has only the layers it needs: no empty folders, no files at the module root. A module may import another module's files directly; there is no index file.
- `src/pages/` holds only thin route files: each imports a module component or handler and renders or re-exports it, plus what Astro needs in the route file itself. `src/content.config.ts`, the posts in `src/content/blog/` and `src/styles/global.css` stay where they are.

## Code

- File names: every `.ts` file under `src/` is `<kebab-name>.<role>.ts`, optionally with `.spec` before `.ts` for its tests, with a role from `client, config, constants, content, errors, handler, helper, mapper, parser, query, repository, schema, schemas, service, snapshot, types, util`. A file that belongs to another carries both roles, the kind last: `github.client.types.ts`. Files Astro names itself are exempt: `src/content.config.ts` and the route files in `src/pages/`. (lint-enforced)
- Folder rules: `client`, `query`, `repository`, `mapper` and `snapshot` live only in `infrastructure/`, `content` only in `content/`, `handler` only in `presentation/`; the other roles fit any layer. Both roles of a two-role name count. (lint-enforced)
- `.astro` components are bare kebab-case (`post-page.astro`) and live only in a module's `presentation/`; route files in `src/pages/` are exempt. (enforced by `scripts/check-files.ts`)
- No `export default`; every export is named. The only exceptions are files a tool loads through their default export, listed in the `import/no-default-export` override in `oxlint.config.mts`. (lint-enforced)
- One import statement per module; types and values together use `type` inside the braces (`import { type CollectionEntry, render } from 'astro:content'`). (lint-enforced)
- A parameter's type is named: an interface, a type alias or a type derived from one, never an inline object type. (lint-enforced)
- No `let` inside functions: use `const` and move the use into the block that assigns the value, return early, or extract a function. Module-level state and loop heads may use `let`. (lint-enforced)
- Type parameters are `T` or `T` followed by a PascalCase name (`TPost`). (lint-enforced)
- Consecutive single-line module-level `const` declarations stay together without blank lines. (lint-enforced)
- Implementation files stay under 400 lines; split by role before they grow past that. Specs have no length limit. (lint-enforced)
- Comments are one line and only say a why the code cannot show, about four per file at most. No narration, no history, no comment that restates a signature. A comment directly above a module-level declaration is JSDoc (`/** ... */`), never `//`. (lint-enforced)
- Every function exported from a `*.helper.ts`, `*.helper.mts`, `*.util.ts` or `*.util.mts` file has a JSDoc block that says what it returns or why. (lint-enforced by `mnigos/helper-jsdoc`)
- Declare each type inferred from a Zod schema (`z.infer`, `z.input`, `z.output`) directly under that schema, with no blank line; several types of one schema follow it consecutively. (lint-enforced by `mnigos/inferred-type-placement`)
- Module-level constant objects and arrays use `as const`, plus `satisfies <Type>` when a type for their shape already exists (`as const satisfies Record<ModuleLayer, number>`). Never invent the type on the spot: `satisfies Record<'a' | 'b', T>` that re-lists the object's own keys checks nothing. (lint-enforced by `mnigos/no-self-keyed-satisfies`)
- No non-null assertions (`value!`). (lint-enforced by `typescript/no-non-null-assertion`)
- Interfaces for object shapes; type aliases for unions, primitives and computed types.
- `function` declarations for extracted block-body functions; arrows for callbacks and short expression helpers.
- Return early instead of nesting, and skip braces for single-statement blocks.
- `to*` names only for transformations; `get*` for selecting or computing a value.
- Parse only at real boundaries: env vars, fetched JSON, committed snapshots, content data and CLI or API output in `.github/scripts/`. Use Zod there, with Zod v4 top-level validators (`z.url()`, `z.email()`, `z.iso.date()`). No defensive guards or coercers for data that is already typed.
- Run `bun run check:fix`; the `mnigos/*` rules in `tooling/oxlint-plugin` enforce the rest of the style.

## Styling

- No arbitrary Tailwind values or variants (`text-[13px]`, `gap-[9px]`, `aria-[current=page]:`). Use the theme in `src/styles/global.css`:
  - the type scale `text-micro`, `text-caption`, `text-small`, `text-base`, `text-title`, `text-copy`, `text-lede`, `text-heading`, `text-figure`, `text-page-title`, `text-headline`, `text-display`, `text-display-lg`, each with its own line height; where an element's line box sets the layout, keep it with a spacing line height (`text-small/5`);
  - the spacing scale, any multiple of 0.25 (`py-3.25` for 13px);
  - `tracking-figure`, `max-w-lede`, `max-w-intro`, `max-w-measure`, `max-w-page`, the `grid-cols-aside`, `grid-cols-facts`, `grid-cols-year`, `grid-cols-terms`, `grid-cols-stack` and `bullet` utilities and the `current-page`, `term` and `description` variants.
- When a value is missing, add a token or utility to `global.css` named by its role, not its number. Plain CSS declarations in `global.css` are fine. (enforced by `bun run check`)

## Testing

- Vitest globals are on: never import `test`, `describe`, `vi` or `expect` from `vitest`; type-only imports are fine. (lint-enforced)
- Use `test`, not `it`. (lint-enforced by `vitest/consistent-test-it`)
- A spec sits next to the file it tests and shares its stem: `post.helper.spec.ts` beside `post.helper.ts`, `contributions.snapshot.spec.ts` beside `contributions.snapshot.json`. A test of a rule across many files is a `*.convention.spec.ts`; under `src/` it keeps a role, `<name>.<role>.convention.spec.ts`. Split specs of one file are merged into its spec. (lint-enforced by `mnigos/spec-beside-source`)
- Specs have no line limit; do not split them for size.
- Separate each lifecycle hook (`beforeEach`, `afterEach`, `beforeAll`, `afterAll`) from its sibling statements, other hooks included, with a blank line. (lint-enforced by `mnigos/test-hook-spacing`)
- Define module mocks inline in the `vi.mock` factory, never with `vi.hoisted` (`vi.hoisted` is lint-enforced by `vitest/no-restricted-vi-methods`). When a test needs a typed handle on an overloaded export that `vi.mocked` cannot narrow (Astro's `getCollection`), keep a module-level `vi.fn<Signature>()` and let the factory call it lazily.
- Assert a successful async result with `expect(await promise)`, never `.resolves`; keep `.rejects` for expected errors. (lint-enforced)
- When a test checks behavior derived from an exported constant, import the constant instead of copying its values or count.
- Do not assign `const result` only to assert it once; inline the call. Keep a named value when it is reused or its name explains the test.

## Linear

- Tickets live in the Rigtch Linear workspace, team `MNG` (Mnigos). Never use `linear-ludus` or any Ludus Linear tool.
- Work on the branch Linear generates for the ticket (`mng-<n>-<slug>`) and name it in the PR as `Fixes MNG-<n>`.
- The ticket's status follows the work: `In Progress` when implementation starts, `In Review` once its ready PR is open, `Done` when the PR merges, and back to `Todo` with a short comment when the work stops without an open PR.

## Git and GitHub

- Open ready-for-review PRs by default, following the `pull-request` skill.
- Size a PR by what the owner reviews: work in one area at the same risk level shares a PR while its code stays under about 400 changed lines (snapshots and lockfiles do not count); each ticket stays its own commit.
- Rate every PR with the `pr-risk` skill (`Low Risk`, `Medium Risk`, `High Risk`, `Blocked`).
- A PR that changes what a visitor sees carries desktop and mobile screenshots.
- Never prefix a branch with `codex/`, `claude/` or `t3code/`.
- Labels other than the risk labels are managed by workflows: `size:*` by PR Size and `* Priority` by Linear Priority Labels; never set them by hand.

## Writing

Never use em dashes or en dashes anywhere in this repository, including code, comments, copy, commit messages and pull request text. End the sentence or use a comma instead. `bun run check` fails on either character in a tracked file.

## Skills

Repo skills in `.agents/skills/`, linked into `.claude/skills` and `.codex/skills`: `pull-request` (opening a PR), `pr-risk` (risk labels on PRs), `adr-authoring` (`docs/decisions`), `domain-model` (modules and layers). `impeccable` (UI and design work, reads `PRODUCT.md`, `DESIGN.md` and `.impeccable/design.json`) is third-party: it is committed under `.agents/skills/impeccable/` at the version pinned by `skills-lock.json`, `bun run skills:install` restores or updates it, and it stays out of lint, formatting, typecheck and the dash check. Never edit its files by hand.

## Astro

When asked to start the dev server, use background mode: `astro dev --background`, and manage it with `astro dev stop`, `astro dev status` and `astro dev logs`.

Full documentation: https://docs.astro.build. Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
