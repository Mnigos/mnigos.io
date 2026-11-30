import type { DayTooltipCopy } from '../domain/contribution.types'

export const CONTRIBUTION_COPY = {
	contributionsOne: '{n} contribution',
	contributionsMany: '{n} contributions',
	noContributions: 'No contributions',
	tooltipSplit: 'GitHub {github} · GitLab {gitlab}',
} as const satisfies DayTooltipCopy
