# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three kinds of reader come to mnigos.io, Igor Makowski's personal site.

- Recruiters and hiring managers. They want to know what Igor does now, where he worked, what he owned there and which tools he used, and how to reach him. `/work` is the page written for them.
- Developers who know him from rigtch.fm or his open source work (T3 Code, oRPC, platform-hono). They want proof that the person behind the project is real and active: the contribution history, the numbers behind rigtch.fm and the code he has merged into other projects.
- Readers of the blog. They want to read a post without anything in the way, and find the project it describes.

## Product Purpose

The site is Igor's record of work. The home page shows his GitHub and GitLab contributions since 2021 with the job he held at the time, the rigtch.fm numbers, his open source work and his latest posts; a day of the grid opens what was done on it. `/work` lists rigtch.fm and each job with what he did there and the stack. `/rigtch` describes his own product. `/uses` lists the tools he builds with and the hardware on his desk. `/blog` holds his writing.

It succeeds when a recruiter leaves knowing what he can be hired for, a developer believes the numbers, and a reader finishes the post.

## Positioning

The site shows evidence instead of describing it: a contribution grid built from real data, structured numbers with a recorded source and check date, a product with 88,000 listeners that he builds and runs alone, and posts about how it works. It has no skill bars and no testimonials.

## Operating Context

- A static Astro site. A daily workflow refreshes the contribution snapshots and commits them, so the grid and the commit strips stay current.
- One client script, on the home page only, opens the day detail under the grid (ADR 0002). It loads data from the same origin, sends nothing anywhere, and without it the page works as before with the CSS tooltip.
- Every page and post has its own link preview image.
- Igor approved the content fact by fact: every number, job, project and link on the site was accepted by him one by one.

## Capabilities and Constraints

- The structured facts in `src/modules/profile/content/` (rigtch.fm and open source numbers) each carry a source and the date they were checked, and change only when Igor checks them again. Numbers inside approved sentences, such as the Ludus AI user count, are part of that copy. The contribution data refreshes on its own.
- English only. Contact is through the GitHub, X and LinkedIn links; RSS is there to subscribe. There is no contact form.
- Dark theme only, with no theme switch. No analytics and no cookies.
- The published posts `src/content/blog/why-rigtch-fm-stores-every-play.mdx` and `src/content/blog/precomputing-stats-made-the-database-huge.mdx` are Igor's own writing. Their text is not edited by anyone else; their layout and typography may change.

## Brand Commitments

- The name is `mnigos.io`, shown next to the hexagon mark.
- Voice: first person, plain and factual. Short sentences, concrete nouns, numbers instead of adjectives. No em dashes or en dashes anywhere.
- Igor's own words on the site as of 2026-11-25: he likes its overall feel, but there is too much filler and it looks too AI. The brief that followed is fewer, better things, and nothing that reads as a template.

## Evidence on Hand

- Contribution data: committed GitHub and GitLab snapshots from 2021, public day details per year, and rigtch.fm commit and pull request snapshots from November 2022 (see `ARCHITECTURE.md`).
- rigtch.fm facts: listeners, plays stored, the month every play started being saved and the month the paid plan went live, each with a source.
- Open source facts: merged pull request counts and npm downloads, each with a source link.
- Four rigtch.fm screenshots in `src/modules/rigtch/content/screenshots/`.
- Two published posts, both about how rigtch.fm stores and computes its data.
- No testimonials, client logos, photos of Igor or downloadable CV exist, and none should be invented.

## Product Principles

1. Show the record, then say as little as needed about it. The grid, the numbers and the job lists carry the pages.
2. A structured number goes on the site only with its source and check date.
3. Fewer, better things. A change removes or sharpens before it adds.
4. On a post, the text comes first.

## Accessibility & Inclusion

Target: WCAG 2.2 AA. Text colours reach at least 4.5:1 on the near-black background, links show a visible focus outline, and every contribution day shows its count and date in a tooltip, because colour alone cannot. The header shrink and the day detail's opening respect reduced motion; the header's scroll progress line still draws with it on.
