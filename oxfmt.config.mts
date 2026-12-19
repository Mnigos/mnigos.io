import { defineConfig } from 'oxfmt'
import ultracite from 'ultracite/oxfmt'

export default defineConfig({
	...ultracite,
	arrowParens: 'avoid',
	insertFinalNewline: true,
	proseWrap: 'preserve',
	semi: false,
	singleQuote: true,
	useTabs: true,
	sortImports: { newlinesBetween: false, partitionByNewline: true },
	sortTailwindcss: { stylesheet: './src/styles/global.css' },
	overrides: [{ files: ['**/*.json'], options: { useTabs: false } }],
	ignorePatterns: [
		...(ultracite.ignorePatterns ?? []),
		// Third-party skill restored by `bun run skills:install`, also reached through the two skill symlinks.
		'.agents/skills/impeccable/**',
		'.claude/skills/impeccable/**',
		'.codex/skills/impeccable/**',
		// Written by the contributions refresh script, one line per year.
		'src/modules/contributions/infrastructure/contributions.snapshot.json',
		// Written by the contributions refresh script, one line per day.
		'src/modules/contributions/infrastructure/day-details-*.snapshot.json',
		// Written once by a conversion script, one line per day.
		'src/modules/contributions/infrastructure/gitlab-events.snapshot.json',
	],
})
