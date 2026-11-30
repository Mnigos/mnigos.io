import type { DayTooltipCopy, GitLabKind } from '../domain/contribution.types'

export const CONTRIBUTION_COPY = {
	contributionsOne: '{n} contribution',
	contributionsMany: '{n} contributions',
	noContributions: 'No contributions',
	tooltipSplit: 'GitHub {github} · GitLab {gitlab}',
} as const satisfies DayTooltipCopy

export const DAY_PANEL_COPY = {
	detailTotalOne: '{n} contribution',
	detailTotalMany: '{n} contributions',
	pullRequestsOne: '{n} pull request',
	pullRequestsMany: '{n} pull requests',
	commitsOne: '{n} commit',
	commitsMany: '{n} commits',
	reviewsOne: '{n} review',
	reviewsMany: '{n} reviews',
	issuesOne: '{n} issue',
	issuesMany: '{n} issues',
	repositoriesCreatedOne: '{n} repository created',
	repositoriesCreatedMany: '{n} repositories created',
	countSeparator: ' · ',
	privateLabel: 'private',
	otherPrivateWork: 'Other private work',
	gitLabLine: 'GitLab at Tenset',
	gitLabNote:
		'From my work at Tenset. Only event counts exist here, without repository names or titles.',
	gitLabKinds: {
		pushes: { one: '{n} push', many: '{n} pushes' },
		mergeRequestsOpened: {
			one: '{n} merge request opened',
			many: '{n} merge requests opened',
		},
		mergeRequestsMerged: {
			one: '{n} merge request merged',
			many: '{n} merge requests merged',
		},
		approvals: { one: '{n} approval', many: '{n} approvals' },
		issuesOpened: { one: '{n} issue opened', many: '{n} issues opened' },
		issuesClosed: { one: '{n} issue closed', many: '{n} issues closed' },
		comments: { one: '{n} comment', many: '{n} comments' },
		other: { one: '{n} other event', many: '{n} other events' },
	},
	groupPullRequestsOpened: 'Pull requests opened',
	groupOtherDayPullRequests: 'Commits to other pull requests',
	groupCommitsWithoutPullRequest: 'Commits without a pull request',
	openedOn: 'opened {date}',
	previousDay: 'Previous day',
	nextDay: 'Next day',
	close: 'Close',
	gridLabel: 'Contributions in {year}',
	dayDetailLabel: 'Contributions on {date}',
	noDetailForDay: 'Detailed breakdown unavailable for this day',
} as const satisfies Record<string, unknown> & {
	gitLabKinds: Record<GitLabKind, unknown>
}
