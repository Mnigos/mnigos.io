# Architecture

A single Astro 7 package that builds a fully static site: every page, the sitemap and the RSS feed are rendered at build time into `dist/`. There is no server and no client framework. Rules: [AGENTS.md](AGENTS.md). Decisions: [docs/decisions](docs/decisions).

## Layout

| Path                    | What it is                                                                                                                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/<module>/` | One feature area, split into the layer folders it needs: `domain/`, `infrastructure/`, `presentation/`, `content/`. For example `site` (layout, home page) and `blog` (post query, post helpers, blog pages, RSS handler).                                        |
| `src/pages/`            | Thin route files. Each renders a module component or re-exports a module handler; `blog/[id].astro` re-exports `getStaticPaths` from the blog query.                                                                                                              |
| `src/content/blog/`     | Posts as Markdown or MDX. The file name is the slug.                                                                                                                                                                                                              |
| `src/content.config.ts` | The `blog` collection and its Zod schema, where Astro looks for it.                                                                                                                                                                                               |
| `src/styles/`           | `global.css` holds the Tailwind 4 theme, utilities, and post prose and code block styles; Tailwind scans only `src/` for class names. `link-stroke.svg` is the link stroke, which Vite inlines into the stylesheet.                                               |
| `tooling/`              | `oxlint-plugin/` holds the `mnigos/*` oxlint rules, loaded through `jsPlugins` in `oxlint.config.mts`: file roles, role folders, module layout and code style. `styles/` checks the stylesheet's assets, such as the link stroke colour against the accent token. |
| `scripts/`              | Bun scripts. `check-files.ts` runs in `bun run check`: no em or en dashes in tracked files, and `.astro` component names and folders.                                                                                                                             |
| `public/`               | Files copied to `dist/` as they are, such as the favicon.                                                                                                                                                                                                         |
| `wrangler.jsonc`        | The static-assets-only Cloudflare Worker `mnigos-io` that serves `dist/` on `mnigos.io`. Builds, Previews, the domain and rollbacks: [docs/deploy.md](docs/deploy.md).                                                                                            |
| `docs/decisions/`       | Architecture decision records.                                                                                                                                                                                                                                    |

Outside `src/modules/`, `src/` holds only `src/content.config.ts` with its spec, `src/pages/`, `src/content/`, `src/styles/` and `*.d.ts` files, and lint fails on any other TypeScript file there. Specs sit next to the file they test as `<name>.spec.ts` in `src/`, `tooling/` and `scripts/`, and `bun run test` runs all of them.

## Build-time data flow

1. Astro loads the `blog` collection from `src/content/blog/` and validates each post's frontmatter against the schema in `src/content.config.ts`.
2. `infrastructure/` reads the outside world at build time: `blog/infrastructure/posts.query.ts` returns the published posts and the post paths with each post's neighbours. Other build-time reads, such as `fetch` or files, belong here too.
3. `domain/` shapes the data with pure functions: `blog/domain/post.helper.ts` sorts posts newest first, formats their dates, counts reading time and finds each post's older and newer neighbour.
4. `presentation/` renders it: `.astro` components wrap the content in `site/presentation/layout.astro`, and `blog/presentation/rss.handler.ts` builds the feed. Code blocks are highlighted at build time by Shiki with `blog/presentation/code-theme.config.ts`, whose colours are the site's CSS variables.
5. `src/pages/` maps each URL to one of those components or handlers, and `astro build` writes static HTML, `rss.xml` and the sitemap into `dist/`.

## Link previews

Every page passes its title, description and preview image path to the layout, which emits the canonical, Open Graph and X card tags from `link-preview/domain/page-meta.helper.ts`. `src/pages/og/[...slug].png.ts` renders one 1200x630 PNG per page and published post with satori and resvg, reading the committed static fonts in `link-preview/infrastructure/fonts/` (Martian Mono Condensed ExtraBold and Regular, Archivo Regular, OFL), the colors from `global.css` and the logo from `public/favicon.svg`. The home and work images end with the last 26 weeks of contributions from the committed snapshots, on the work page's weekly scale.

## Contribution data

The home page grid and the yearly totals show GitHub and GitLab contributions added per day. `loadContributionYears` in `contributions/infrastructure/contributions.client.ts` is the only place that combines them, so every page that reads it gets the combined numbers.

- GitHub: the contribution calendar from the GitHub GraphQL API, one request per year from 2021. With `GH_CONTRIBUTIONS_TOKEN` set the build fetches it, otherwise it reads the committed `contributions.snapshot.json`. `bun run contributions:refresh` rewrites that snapshot when the GitHub numbers changed. The `Refresh contributions` workflow runs it every day and commits the result to `main` ([docs/deploy.md](docs/deploy.md)).
- GitLab: `gitlab-events.snapshot.json` holds daily event counts from the gitlab.com events API for the account Igor used at Tenset, fetched on 2026-11-25. A day counts its events: pushes, merge requests opened and merged, approvals, issues opened and closed, comments and other events. Branch deletions do not count.
- Gaps: GitLab keeps events for 5 years, so days before 2021-12-08 were already deleted. The self-hosted GitLab used after mid January 2024 was never available, so nothing after 2024-01-16 is counted.
- Commits do not count because they come from push events, which repeat the same commits after every rebase and merge: 2022-02-01 had 249 with commits counted and 47 by events.
- The GitLab file is the only durable copy of this data. It keeps all ten event counts per day, and neither the build nor the refresh script regenerates it.

### Day detail

`day-details-<year>.snapshot.json`, one file per year from 2021, holds what was done on each day in public repositories, for the day detail on the home page grid. `bun run contributions:refresh` writes them; nothing else reads GitHub for them.

- Shape: `repositories` maps each repository node id to its current `owner/name`, and `days` maps each date to the repositories worked on that day. A repository day has `counts` (commits, pull requests, reviews, issues and repositories created, in that order), `pullRequests` opened that day as number and title, and `commits` as full oid, first line of the message and, when the commit belongs to a pull request of the same public repository, that pull request's number. One line per day keeps a daily diff to the days that changed.
- Counts: they come from the by-repository lists of GitHub's `contributionsCollection`, the same numbers the calendar adds up, never from the length of a list. Commit lists come from each repository's default branch history filtered by the viewer's node id, so commits from every email linked to the account count. Forks are skipped because the calendar never counts their commits. About 3% of commits land near midnight on the other side of the calendar's day; the counts stay as GitHub gives them and the list as fetched.
- Day rule: Europe/Warsaw. GitHub's calendar counts in the account's time zone, and counting pull requests by their UTC day put 11% of them on the wrong day. Commit contributions arrive dated at midnight Pacific of their calendar day, so their date is taken as it is; every other instant, such as a pull request's creation or a commit's author date, is converted to its Europe/Warsaw day. The rigtch.fm snapshots below follow the same rule.
- Other private work: for a day, the calendar count minus the public counts minus the rigtch.fm commits and pull requests that day. The by-repository lists never include private repositories, so the rest is private work. After the fill on 2026-11-30 the result was negative on 1 of 1,304 days with activity, 2026-10-04; on such a day the day detail shows neither the rigtch.fm nor the private line. GitLab is its own count and never part of the subtraction.
- Incremental refresh: each run fetches the by-repository lists of every year, about 34 GraphQL points and 80 seconds in all. It fetches commit history only for repository days whose counts changed and for the last 35 days, because a pull request opened later links earlier commits. A full fill from empty files took 99 points and 193 seconds on 2026-11-30. A file is written only when its content changed.
- Removal: a repository that is no longer in any by-repository list, because it became private, was deleted or left the account, is removed from every stored day in the same run. A rename keeps the node id and only changes the name. When a list reaches 100 repositories GitHub may have cut it, so that run removes nothing and adds a warning to the run summary.
- Privacy: the queries select only the fields above, and a private repository in any list stops the run before anything is written. Logs show only fixed text, per-year totals and HTTP statuses, never a GraphQL error message, because those echo repository names.

### rigtch.fm commits and pull requests

The rigtch.fm section on the work page and the `/rigtch` page show a strip of weekly commit counts from 2022-11-01 to the current week, on its own thresholds because weekly commit sums are far smaller than contribution sums. `loadRigtchFmCommitYears` in `contributions/infrastructure/rigtch-fm-commits.client.ts` adds up two committed snapshots that hold only dates and counts. These numbers stay out of the home page grid and the yearly totals. The day detail names rigtch.fm with its commit and pull request counts for the day, from the four snapshots below.

- Sources: the private repositories `Rigtch/rigtch-fm-api` and `Rigtch/rigtch-fm-www`, both archived, and the monorepo `Rigtch/rigtch.fm`. Only commits on each repository's default branch count, merges included, because squash-merged pull request branches would count the same work twice. Pull requests count when the login `Mnigos` opened them, whatever happened to them later.
- Date rule: a commit counts on its author date and a pull request on its creation date, both converted to their Europe/Warsaw day, the rule of the day detail above. The author date is when the work was written and survives rebases and merges, while the commit date changes on every rebase.
- Archives: `rigtch-fm-archive-commits.snapshot.json` and `rigtch-fm-archive-pulls.snapshot.json` were counted once on 2026-11-30 with the GitHub REST API on the default branch of each repository, keeping only commits GitHub attributes to the login `Mnigos` and pull requests that login opened. The commit file holds 1,821 commits: 206 in 2022, 507 in 2023, 1,107 in 2024 and 1 in 2025. Nine commits from 2024 were made with an email not linked to the account, so GitHub does not attribute them and the calendar never counted them. The pull request file holds 326 pull requests: 30 in 2022, 86 in 2023 and 210 in 2024. Nothing regenerates either file.
- Monorepo: `rigtch-fm-commits.snapshot.json` and `rigtch-fm-pulls.snapshot.json` are rewritten by `bun run contributions:refresh` from the GitHub REST commit list of `Rigtch/rigtch.fm` filtered by the login `Mnigos` and from its pull request list filtered to the same login, so no email list exists. Each file is mapped straight to dates and counts, so no number, title, branch or login is stored. The refresh keeps a file when its days are unchanged and keeps it as it is when its request fails ([docs/deploy.md](docs/deploy.md)).
- No commit counts twice: on 2026-11-25 the three repositories shared no commit SHA and no pair of author timestamp and author email, the archives receive no new commits, and the REST list returns each SHA once. The sum of the two commit files therefore needs no deduplication.

## Decision records

- [0001: Naming and layering conventions](docs/decisions/0001-naming-and-layering-conventions.md)
