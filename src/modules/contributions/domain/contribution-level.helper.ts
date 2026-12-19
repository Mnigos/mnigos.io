import type { ContributionLevelThresholds } from './contribution.types'

const DAILY_THRESHOLDS: ContributionLevelThresholds = [
	1, 5, 13, 31, 81, 151, 251, 351,
]

/** The shade level of a day: how many thresholds its count reaches. */
export function getContributionLevel(
	count: number,
	thresholds = DAILY_THRESHOLDS
) {
	return thresholds.filter(threshold => count >= threshold).length
}
