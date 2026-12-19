---
name: pull-request
description: Use when the user asks to open, create, or prepare a GitHub pull request for mnigos.io from the current branch.
---

# Pull Request

Use this skill when the user asks for a PR in `Mnigos/mnigos.io`.

## Related Skills

- Rate every PR with `pr-risk` right after opening it.
- Commits follow Conventional Commits; `commitlint` checks them in the `commit-msg` hook and in CI.

## Flow

1. Inspect the branch, status, recent commits and the diff against `main`.
2. If uncommitted changes exist, commit only those within the requested scope. The PR request authorizes the necessary commits and push; do not ask again.
3. Run `git fetch origin main` and rebase onto `origin/main` before creating the PR; after rebasing an already pushed branch, push with `--force-with-lease`.
4. Run `bun run astro sync`, `bun run check`, `bun run typecheck`, `bun run test` and `bun run build`, the same steps as CI.
5. Push the branch and open a ready-for-review PR unless the user says otherwise. Size it by what the owner reviews: work in one area at one risk level shares a PR while it stays under about 400 changed lines, not counting snapshots and lockfiles.
6. Write the description with the format below.
7. For UI changes, attach desktop and mobile screenshots with the rules below.
8. Rate the PR with `pr-risk`. Rate again after a push that changes what the PR does.
9. Before reporting the PR as ready, check it on GitHub, not locally: `gh pr view --json mergeable,mergeStateStatus` shows `MERGEABLE`, `gh pr checks` has no failing or pending check on the head (CI and the Cloudflare Workers Builds check), the PR has 0 unresolved review threads (`gh api graphql` on `pullRequest.reviewThreads`, counting `isResolved: false`), and the screenshot checklist is complete. Say so when anything is red, pending, conflicting or unresolved.

## Description Format

The description guides a reviewer; a reviewer should absorb it in under a minute.

- Open with two or three short sentences: what was wrong or missing, what this PR does, what it leaves out. No heading above them.
- Then, in this order and only when non-empty: `## What changes`, `## How to review` (large PRs only, one sentence), `## Validation` (one sentence: what ran and the numbers), `## Deploy` (anything beyond the automatic Cloudflare deploy of `main`, such as a new repository secret or a dashboard setting), then `Fixes MNG-<n>` for the Linear ticket.
- `What changes` is at most five one-line bullets, each an effect a reviewer can see.
- Hard caps: 120 words for a small PR, 200 for a large one. At most one backticked name per bullet or sentence. No file inventories, no review history, no tool attribution.
- No em dashes or en dashes anywhere, as in the rest of the repository.

## UI Screenshots

- Every PR that changes what a visitor sees needs screenshots of each affected page at desktop and mobile widths, including changed states such as the open day detail or a hover tooltip. UI work is incomplete until they are attached and checked.
- Capture the Cloudflare Preview of the latest PR revision or the local dev server at that revision, and look at each image to confirm the view and state.
- Upload screenshots as GitHub attachments (`gh pr edit --attach` when available) and embed them in the description with a caption above each, stacked one per row, never in a table. Commit no screenshot files and leave no local paths in the body.
- Read back the saved description and check that every image renders.

## Rules

- Open ready-for-review PRs unless the user says otherwise.
- Branches use the name Linear generates for the ticket (`mng-<n>-<slug>`); never prefix one with `codex/`, `claude/` or `t3code/`.
- Create no labels other than the risk labels `pr-risk` defines. `size:*` comes from the PR Size workflow and `* Priority` from the Linear Priority Labels workflow, which reads the MNG ticket from the branch name.
- Post no GitHub comments or discussions unless asked; the `pr-risk` comment is the one exception.
- Use `gh` for GitHub operations.
- Before editing files while preparing a PR, read at least 3 similar files.
