# ADR 0002: First client script, for the day detail

**Status:** Accepted
**Date:** 2026-11-30

## Context

Until now the site shipped no JavaScript: every page is static HTML and CSS, and the day tooltip on the home page grid works from `data-*` attributes and `:hover` alone. The day detail (MNG-31) opens what was done on a day under its year strip, steps to the previous and next day, and works on phones and from the keyboard. CSS cannot do that: a phone cell is about 4.8 px wide, so a tap has to be turned into the nearest day from the pointer position; the strips need one tab stop each with arrow keys; and a day's repositories, pull requests and commits for all years come to about 680 KB of JSON, which cannot sit in the home page.

## Decision

- The home page ships one script through Astro's own `<script>` handling in `contributions/presentation/day-panel.astro`: plain TypeScript in `day-panel.service.ts` (strips, picking, keyboard, loading) and `day-panel-render.helper.ts` (lines from the `<template>` elements in the same component). No framework, no dependency, no island.
- The data comes from static files built from the committed snapshots, one per year at `/contributions/<year>.json`. The script loads a year on the first open of a day in it and keeps it in memory for the visit.
- The script may: add a tab stop, `role` and `aria-label` to the strips and the focused day, mark the picked day, fetch those JSON files from the same origin, and clone the panel templates and fill them with `textContent` and `href`s to `https://github.com/<repo>/pull/<n>` and `/commit/<oid>`.
- The script may not: use `innerHTML` or any other way of turning data into markup, load anything from another origin, send anything anywhere (no analytics, no tracking, no storage), or change the page before a strip is used beyond the attributes above.
- Without JavaScript the page stays exactly as before: the grid and the CSS tooltip, no focusable cells, no empty panel and no layout shift. The panel exists only once the script clones it.

## Consequences

- The script is 8.2 KB raw and 3.3 KB gzip as shipped in `dist/_astro/` on 2026-11-30, loaded only by the home page. The templates add 5.6 KB raw to the home page, about 1.2 KB gzip. The yearly JSON files are 34 KB to 328 KB raw, 6 KB to 109 KB gzip, the largest being the current year.
- The browser code has no type check against real data at runtime: it trusts the JSON the same build wrote, which `contributions/domain/contribution.types.ts` types on both sides.
- `astro check` and oxlint cover the script like any other TypeScript file; the file roles are `service` and `helper` in `presentation/`.
- To remove it: delete `day-panel.astro`, `day-panel.service.ts`, `day-panel-render.helper.ts`, the `<DayPanel />` line in `site/presentation/home-page.astro`, the route `src/pages/contributions/[year].json.ts` with `day-panel.handler.ts`, `day-panel.helper.ts` and `day-panel.query.ts`, and the `data-picked` and `grid-cols-panel-*` rules in `global.css`. The tooltip keeps working, and the `data-year-strip` and `data-weeks` hooks on the year strip can go too.

## Related

- ADR 0001: naming and layering conventions
- `ARCHITECTURE.md`: Day detail
