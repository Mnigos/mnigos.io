---
name: mnigos.io
description: Igor Makowski's record of work, a contribution grid, a product, jobs and posts on near-black.
colors:
  bg: '#0a0a0b'
  cell: '#171615'
  code: '#111110'
  ink: '#ece8df'
  body: '#d6d2c8'
  dim: '#aaa59b'
  faint: '#7f7a70'
  line: '#272724'
  line-strong: '#3b3a35'
  accent: '#ff5a2e'
  accent-soft: '#ffc2a3'
  on-accent: '#0a0a0b'
  level-1: '#3a1a10'
  level-2: '#6e2a14'
  level-3: '#b23f1a'
  level-4: '#ff5a2e'
  level-5: '#ff8a66'
  level-6: '#ffb89c'
  level-7: '#ffe1d2'
  level-8: '#ffffff'
typography:
  display:
    fontFamily: 'Martian Mono, ui-monospace, monospace'
    fontSize: '2.75rem'
    fontWeight: 800
    lineHeight: 1
    letterSpacing: '-0.045em'
    fontVariation: "'wdth' 75"
  headline:
    fontFamily: 'Martian Mono, ui-monospace, monospace'
    fontSize: '1.6875rem'
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: '-0.045em'
    fontVariation: "'wdth' 75"
  heading:
    fontFamily: 'Martian Mono, ui-monospace, monospace'
    fontSize: '1.3125rem'
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: '-0.045em'
    fontVariation: "'wdth' 75"
  figure:
    fontFamily: 'Martian Mono, ui-monospace, monospace'
    fontSize: '1.4375rem'
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: '-0.03em'
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 80"
  lede:
    fontFamily: 'Archivo, system-ui, sans-serif'
    fontSize: '1.1875rem'
    fontWeight: 400
    lineHeight: 1.45
  title:
    fontFamily: 'Archivo, system-ui, sans-serif'
    fontSize: '1.03125rem'
    fontWeight: 600
    lineHeight: 1.55
  body:
    fontFamily: 'Archivo, system-ui, sans-serif'
    fontSize: '0.96875rem'
    fontWeight: 400
    lineHeight: 1.55
  prose:
    fontFamily: 'Archivo, system-ui, sans-serif'
    fontSize: '17.5px'
    fontWeight: 400
    lineHeight: 1.68
  label:
    fontFamily: 'Archivo, system-ui, sans-serif'
    fontSize: '0.8125rem'
    fontWeight: 400
    lineHeight: 1.55
  date:
    fontFamily: 'Martian Mono, ui-monospace, monospace'
    fontSize: '0.8125rem'
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 80"
rounded:
  none: '0'
  cell: '2px'
spacing:
  gutter-phone: '16px'
  gutter: '28px'
  page: '48rem'
  section: '40px'
  section-home: '44px'
components:
  button-primary:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.on-accent}'
    typography: '{typography.label}'
    rounded: '{rounded.none}'
    padding: '7px 14px'
  button-primary-hover:
    backgroundColor: '{colors.accent-soft}'
    textColor: '{colors.on-accent}'
  button-product:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.on-accent}'
    rounded: '{rounded.none}'
    padding: '10px 18px'
  button-product-hover:
    backgroundColor: '{colors.accent-soft}'
  profile-link:
    backgroundColor: '{colors.bg}'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.none}'
    padding: '5px 11px'
  profile-link-hover:
    textColor: '{colors.accent}'
  nav-link:
    textColor: '{colors.dim}'
  nav-link-current:
    textColor: '{colors.ink}'
  day-panel-button:
    backgroundColor: '{colors.bg}'
    textColor: '{colors.dim}'
    rounded: '{rounded.none}'
    size: '36px'
  day-panel-button-hover:
    textColor: '{colors.accent}'
  day-tooltip:
    backgroundColor: '{colors.code}'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
    width: '184px'
  contribution-cell:
    backgroundColor: '{colors.cell}'
    rounded: '{rounded.cell}'
---

# Design System: mnigos.io

## Overview

**Creative North Star: "The contribution grid"**

The home page opens on GitHub and GitLab contributions since 2021, one square per day and one row per year, with the job Igor held above each stretch of weeks. That grid sets the rules for the rest of the site: the record of work is the design, colour encodes quantity, and type labels what the data cannot say by itself. The product facts, the job lists, the stack, the tools and the posts are lists and tables set on the same near-black page with thin rules between rows.

The site is dense the way a kept log is dense: many rows, little chrome, few boxes. One accent colour, cinnabar, marks the mark, the busy days, the numbers, the current page and the links. Two things move: the sticky header, which shrinks as the page scrolls and draws a hand-drawn line under itself as reading progress, through CSS scroll timelines; and the day detail on the home page, the only client script (ADR 0002).

This is a refinement-stage system. Igor approved the look in mockups on 2026-11-25 and likes its overall feel; the work now is removing what reads as filler or template.

**Key Characteristics:**

- Near-black background, warm off-white text, one cinnabar accent.
- Martian Mono, condensed and extra bold, for headings; Martian Mono at 80% width for numbers and dates; Archivo for everything people read.
- Square corners everywhere except the 2px contribution cells, which are square too on phones.
- Thin rules instead of cards; a 2px off-white rule marks each section.
- A hand-drawn cinnabar stroke under links and the current page.
- One column, 48rem wide, with a 16px gutter on phones and 28px from 35rem up.

## Colors

Warm neutrals on near-black with a single saturated orange-red accent and an eight-step heat scale built from it.

### Primary

- **Cinnabar** (#ff5a2e): the hexagon mark, the Contact and Open rigtch.fm buttons, the hand-drawn stroke, numbers in the open source list, month labels in the rigtch.fm history, bullets in the job lists, text selection and keyboard focus outlines. It is also level 4 of the contribution scale.
- **Soft cinnabar** (#ffc2a3): the hover state of every cinnabar button, and strings in code blocks.

### Neutral

- **Near-black** (#0a0a0b): the page, and text on cinnabar.
- **Cell** (#171615): an empty contribution day, inline code background, screenshot frames.
- **Code** (#111110): code blocks and the day tooltip.
- **Ink** (#ece8df): headings, names, link text, the 2px section rules and the outline of a hovered or picked day.
- **Body** (#d6d2c8): paragraphs and post prose.
- **Dim** (#aaa59b): secondary text, dates, navigation at rest, descriptions under titles.
- **Faint** (#7f7a70): legends, the `.io` in the wordmark, contribution totals, notes in the day detail. The lowest text colour in use, at 4.6:1 on Near-black.
- **Line** (#272724): row dividers and box borders.
- **Line strong** (#3b3a35): borders of profile links, day panel buttons and the tooltip.

### Contribution scale

Eight steps from dark ember (#3a1a10) through cinnabar (#ff5a2e) to white (#ffffff), plus Cell for zero. The home grid, the weekly strips on `/work` and `/rigtch`, and the link preview images use it. The scale is the same for every year so years can be compared; the rigtch.fm commit strips use their own thresholds.

### Named Rules

**The One Accent Rule.** Cinnabar is the only hue in the interface. The other hues on the site are inside code highlighting and the rigtch.fm screenshots.

**The Heat Means Count Rule.** The level colours appear where they encode a number of contributions or commits.

## Typography

**Display Font:** Martian Mono at width 75%, weight 800 (the `heading` style), with `ui-monospace` as fallback
**Body Font:** Archivo, variable, with `system-ui` as fallback
**Label/Mono Font:** Martian Mono at width 80% with tabular figures (the `numeric` style), for numbers and dates

**Character:** A condensed, heavy monospace for headings reads like labels stamped on a ledger; Archivo carries the reading. Mono sets names of sections, numbers, dates and code.

### Hierarchy

- **Display** (heading style, 2.75rem from 35rem up and 2.25rem below, line height 1): page titles on `/work`, `/rigtch` and `/uses`.
- **Post title** (heading style, 2.375rem and 1.875rem on phones, line height 1.08, at most 15em wide).
- **Headline** (heading style, 1.6875rem, 1.1): company and product names on `/work`.
- **Heading** (heading style, 1.3125rem, 1.1): section headings and the date in the day detail.
- **Year** (heading style at the figure size, 1.4375rem, line height 1): the year labels of the grid.
- **Figure** (numeric style, weight 700, 1.4375rem, tracking -0.03em): fact values such as 73,000 and 362M. The product name in the home fact row uses the heading style at this size.
- **Lede** (Archivo 400, 1.1875rem, 1.45): the home intro and the `/rigtch` summary, 24em and 34em wide.
- **Copy** (Archivo 400, 1.0625rem): page intros on `/work` and `/uses`, job descriptions.
- **Title** (Archivo 600, 1.03125rem): row titles such as a project, a post, a feature or a repository in the day detail.
- **Body** (Archivo 400, 0.96875rem, 1.55): the default.
- **Prose** (Archivo 400, 17.5px and 16.5px on phones, line height 1.68, at most 34em wide): post text. The first paragraph is 20px in Ink. Prose headings use the heading style at -0.04em: 24px for h2, 19px for h3.
- **Label** (Archivo 400, 0.8125rem): fact labels, legends, the job label above each grid segment (company in 600 Ink, role in Dim), which drops to 0.71875rem on phones.
- **Date** (numeric style, weight 400, 0.8125rem): post dates, periods, history months, the post's reading time. The day tooltip's date and contribution totals use 0.71875rem.

### Named Rules

**The Mono For Data Rule.** Martian Mono sets headings, numbers, dates and code. Sentences are set in Archivo.

**The Tracking Rule.** Headings run at -0.045em (-0.04em in post prose), figures at -0.03em, body text at the font's default.

## Layout

One centred column, 48rem at most, with 16px side gutters on phones and 28px from the `xs` breakpoint (35rem) up.

Sections come in two forms. On the home page and the blog list, the heading sits above a 2px Ink rule, with a link on the right (github.com/Mnigos, All posts), and sections are 44px apart. On `/work`, `/rigtch` and `/uses`, a 2px Ink rule sits above the heading: 40px between sections. Rows inside both are divided by 1px Line rules with about 13px of vertical padding.

Grids and how they change on phones (below 35rem):

- **Title and value** (`grid-cols-aside`): open source rows, home blog rows, blog list rows and the `/rigtch` title with its button stack on phones; `/work` section headings with their period and `/rigtch` post rows stay side by side.
- **Term and description** (`grid-cols-terms`, 148px term column): job groups, What I do on `/work`, the tool lists on `/uses`; one column on phones.
- **Stack** (`grid-cols-stack`, 190px technology column): the Stack section on `/work`; one column on phones.
- **Label list** (`grid-cols-label`, label column at least 96px): rigtch.fm history and stack, the rows on `/uses`; stays two columns on phones.
- **Features** (two columns) and **Stack beside Posts** (two columns) on `/rigtch`; one column on phones.
- **Screenshots** (`grid-cols-screenshots`, 1.6fr 1fr 1fr) on `/rigtch`; stacked on phones with a 4:3 crop.
- **Year strip** (`grid-cols-year`, 62px year column): on phones the year and its total sit on one line above the row, and a day is about 4.8px wide.

## Elevation & Depth

Flat. No element has a shadow. Depth comes from the background steps (Near-black page, Cell for empty days and inline code, Code for code blocks and the tooltip), 1px borders, and the 2px Ink section rules. The day tooltip and a focused day sit above the sticky header by z-index, not by shadow.

### Named Rules

**The No Shadow Rule.** No `box-shadow`, no blur, no glass. Something that needs to stand apart gets a border or a rule.

## Shapes

Square corners everywhere: buttons, profile links, fact rows, the tooltip, screenshots, code blocks. The only rounded shape is the contribution cell at 2px, small enough to read as a square while separating neighbours; below 35rem it drops to 0, because at about 4.8px the radius turns a day into a dot. Two drawn shapes carry the identity: the hexagon mark, an M cut into a hexagon, and the hand-drawn stroke, a slightly wobbling cinnabar line about 3px thick from `link-stroke.svg`.

## Components

### Buttons

Solid, square and rare.

- **Shape:** square corners (0).
- **Header Contact:** Cinnabar background, Near-black bold text at the label size, 7px by 14px. It jumps to the footer links.
- **Open rigtch.fm:** the same colours, bold text at 0.90625rem, 10px by 18px, at the top and the bottom of `/rigtch`.
- **Hover:** background turns Soft cinnabar.

### Profile links

- **Style:** a 1px Line strong border, Ink text at the label size and weight 500, 5px by 11px, square. GitHub, X, LinkedIn and RSS, next to the home intro and in the footer.
- **Hover:** border and text turn Cinnabar.

### Fact row

- **Home:** one bordered row; the first cell is the rigtch.fm product in Cinnabar, 1.15 times as wide as the three fact cells. Two columns on phones.
- **`/work` and `/rigtch`:** equal cells in one row from 35rem up. On phones they make two columns, and with an odd number the last fact spans both (`/work` has three, `/rigtch` four).

### Navigation

- **Style:** Archivo at 0.90625rem in Dim; hover turns Ink. The current page is Ink with the hand-drawn stroke under it. Entries: Work, rigtch.fm, Blog, Uses, then the Contact button.
- **Sticky header:** wordmark and mark on the left, navigation and Contact on the right, a 1px Line rule below. Over the first 90px of scroll the padding shrinks from 18px to 9px, the mark from 26px to 20px and the wordmark from 16.5px to 15px; with reduced motion or without scroll timeline support it stays at full size. The hand-drawn progress line under it grows with reading progress wherever scroll timelines exist.
- **Phones:** the wordmark and Contact share the first line; the navigation takes its own line below.

### Inline links

- **Style:** Ink text with the hand-drawn stroke under it, repeated on each line when the link wraps.
- **Hover:** text turns Cinnabar. **Focus:** a 2px Cinnabar outline with 2px offset.

### Contribution grid, tooltip and day detail

The signature component.

- **Grid:** one row per year since 2021, newest first; each day a square coloured by the contribution scale. The job segments above each row name the company and role.
- **Tooltip:** on hover (only on devices with hover) or keyboard focus, a 184px square panel in Code with a 1px Line strong border shows the date in Dim mono at 0.71875rem, the count in Archivo 600, and the GitHub and GitLab split when both exist. Days in the second half of a year open it to the left. A hovered day gets a 1px Ink outline; the day the detail shows gets 2px Ink; keyboard focus gets 2px Cinnabar.
- **Day detail:** a click, tap or Enter opens it under the year strip: a 2px Ink rule, the date as a heading with a one-line summary, and three square 36px buttons (44px on phones) for previous day, next day and close. Repositories are rows that open to their pull requests and commits, with a chevron that turns 90 degrees; the opening animates for 200ms unless reduced motion is on. Without JavaScript none of this appears and the tooltip still works.
- **Weekly strips:** on `/work` and `/rigtch`, one 9px square per week of a job or of rigtch.fm commits. A one-line legend in Faint follows the rigtch.fm strips and the first job's strip.

## Do's and Don'ts

### Do:

- **Do** use only the tokens in `src/styles/global.css`; when a value is missing, add a token named by its role.
- **Do** keep every corner square, except the 2px contribution cell from 35rem up.
- **Do** separate rows with 1px Line rules and mark sections with a 2px Ink rule.
- **Do** set every number and date in Martian Mono with tabular figures.
- **Do** mark links with the hand-drawn cinnabar stroke. Every link, button and disclosure gets the square 2px cinnabar focus outline with 2px offset from the base layer of `global.css`; contribution days keep theirs at 1px offset.
- **Do** keep text at Faint (#7f7a70) or lighter on #0a0a0b.
- **Do** keep each contribution day its own element with its count and date, so the tooltip and the day detail keep working.

### Don't:

- **Don't** add a theme switch or a light theme.
- **Don't** add client JavaScript beyond the day detail without a decision record like ADR 0002.
- **Don't** add shadows, gradients, glass, rounded boxes or a second accent colour.
- **Don't** use em dashes or en dashes in any copy.
