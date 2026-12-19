---
name: pr-risk
description: Rates the risk of a mnigos.io pull request and records it as a risk label, a "Risk rating" section in the description and a short attributed comment. Use right after opening a PR, after a push that changes what a PR does, and when asked to rate, re-rate or label a PR's risk.
---

# PR risk rating

The rating says how much of the owner's attention a PR needs before it merges. It is not a grade of the code. Read the diff, decide, write the result in the three places below and keep them in sync.

A delegated child or subagent only rates and returns the result to its parent; the parent writes the labels, the description and the comment.

## The rating

Every rated PR gets exactly one risk level, and `Blocked` beside it while a block holds.

| Label         | Color    | Meaning                                                                                                                              |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `Low Risk`    | `2DA44E` | A mistake would be cheap: seen at once and undone in the next PR. The owner can review it quickly.                                   |
| `Medium Risk` | `FBCA04` | The owner will likely comment or ask for a small follow-up, or a mistake would reach visitors but stay small and easy to undo.       |
| `High Risk`   | `D73A4A` | A mistake would publish something wrong about the owner, break the live site or its deploy, or leak a secret. It needs a close read. |
| `Blocked`     | `D6249F` | The PR cannot merge as it stands, whatever its level.                                                                                |

Judge the diff, not the title, the size or the folder. A color change in a profile component is not a profile fact change; ten lines that change which repositories the refresh publishes are not small.

### Blocks

- A waiting block: a required check is red or never ran on the head commit, or the PR waits on another PR. It clears on its own, and the level stays.
- A defect block: the PR breaks a hard repo rule and must change. It commits a secret, a `.env` file or anything from `mockups/`, publishes content the owner has not approved, or adds an em dash or en dash.

### Critical areas

A substantial change in behavior here is `High Risk`; a light touch (a rename, a log line, a comment) is `Medium Risk` at most.

- What reaches production: `wrangler.jsonc` (routes, custom domains, Previews) and `public/_headers`.
- The daily refresh: `.github/workflows/refresh-contributions.yml` and `scripts/refresh-contributions.ts`, which push to `main` with a token and decide which repositories, titles and counts become public.
- Approved facts about the owner: `src/modules/profile/content/`, such as job titles, dates and product numbers.
- Published posts in `src/content/blog/`, including front matter that changes a URL or a publish date.
- Link previews: `src/pages/og/` and the `link-preview` module, which every shared link shows.

### Low lanes

These stay `Low Risk` unless a reason above raises them:

- One bug fix in the code that already owns the behavior, outside the critical areas.
- Changes that never run for a visitor: CI workflows that do not deploy, lint rules, `tooling/`, specs, agent docs and skills, ADRs and docs.
- The daily bot commits of `*.snapshot.json` files.
- Copy and small visual fixes inside one component.

### Medium signals

When nothing above makes it `High Risk`: a new module or page, a new dependency or a major upgrade with code changes, UI that changes several pages, a new client script, or several hundred lines of real code.

### High signals

Besides critical areas: the PR builds a second way of doing something the code already does, changes how the site deploys, or cannot be explained in two or three sentences.

Before writing, make the case for one level up and one level down in a sentence each. If both are equally strong, take the higher one for a critical area and the lower one for a bug fix or a change that does not ship.

## What to write

Write all three only when this skill runs as part of opening or updating a PR, or when asked. Fetch the description right before editing it, so a recent edit is not lost. Never add, remove or rename any other label: `size:*` belongs to the PR Size workflow and `* Priority` to the Linear Priority Labels workflow. A priority says how soon the work matters, not how risky it is; never move the risk level because of it.

1. **Labels.** Create any missing risk label with the color above (`gh label create`). Remove the risk label that no longer applies before adding the new one; remove `Blocked` as soon as the block clears.
2. **Description.** One section, `## Risk rating`, placed after `## Deploy` and before `Fixes MNG-<n>` (or at the end when neither exists). Replace it when it exists; never add a second one. It does not count toward the description's word cap.

   ```markdown
   ## Risk rating

   **Medium Risk.** <two or three sentences for the owner: what in this PR drives the level, and with `Blocked`, which block holds and what clears it>. Rated at commit <7-char sha>, <YYYY-MM-DD>.
   ```

3. **Comment.** Post one on the first rating and on every change of the labels. When a re-rate leaves the labels as they are, refresh the description quietly and post nothing. Never edit or delete an earlier comment; together they are the rating's history. Write the body to a file and post it with `gh pr comment <n> --body-file <file>`:

   ```markdown
   > [!NOTE]
   > 🤖 **<model> on behalf of Mnigos**

   **Risk rating: Medium Risk[, Blocked]**
   <First rating. | Changed from <previous labels>.>

   <the same sentences as in the description>

   Rated at commit <7-char sha>, <YYYY-MM-DD>. The current rating is always in the description under "Risk rating".
   ```

   `<model>` is the model actually writing the rating. No greeting, no list of findings, nothing else.

## When to rate again

Rate again after a push that changes what the PR does (not a rebase or a typo fix), after the owner asks for changes, and after a required check turns red. Raise the level freely; lower it only when its reason is gone.
