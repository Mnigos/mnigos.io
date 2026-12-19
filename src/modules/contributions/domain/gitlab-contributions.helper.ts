import type {
	ContributionYear,
	GitLabEventCounts,
	GitLabKind,
	GitLabEventDays,
} from './contribution.types'
import { getDayOfYear } from './iso-date.helper'

/** Snapshot columns of the GitLab events that count, by kind; commits and branch deletions do not. */
export const GITLAB_KIND_COLUMNS = {
	pushes: 0,
	mergeRequestsOpened: 2,
	mergeRequestsMerged: 3,
	approvals: 4,
	issuesOpened: 5,
	issuesClosed: 6,
	comments: 7,
	other: 9,
} as const satisfies Record<GitLabKind, number>

/** The number of GitLab events of the kinds the calendar counts. */
export function getGitLabContributionCount(events: GitLabEventCounts) {
	return Object.values(GITLAB_KIND_COLUMNS).reduce<number>(
		(sum, column) => sum + (events[column] ?? 0),
		0
	)
}

/** Adds each GitLab day to the GitHub count on the same date, keeps the GitLab part in `gitLabCounts` and raises that year's total by the same amount. */
export function addGitLabContributions(
	years: readonly ContributionYear[],
	gitLabDays: GitLabEventDays
): ContributionYear[] {
	const gitLabEntries = Object.entries(gitLabDays)

	return years.map(({ year, total, counts }) => {
		const added = gitLabEntries
			.filter(([date]) => date.startsWith(`${year}-`))
			.map(
				([date, events]) =>
					[getDayOfYear(date), getGitLabContributionCount(events)] as const
			)
		const merged = [...counts]
		const gitLabCounts = counts.map(() => 0)

		for (const [dayOfYear, count] of added) {
			merged[dayOfYear] += count
			gitLabCounts[dayOfYear] += count
		}

		return {
			year,
			total: added.reduce((sum, [, count]) => sum + count, total),
			counts: merged,
			gitLabCounts,
		}
	})
}
