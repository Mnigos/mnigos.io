import type {
	DayCommit,
	OpenedPullRequest,
	RepositoryDayCounts,
} from './day-detail.schemas'

/** `counts[i]` is the count on Jan 1 + `i` days (UTC) and covers the whole year, future days as 0. */
export interface ContributionYear {
	year: number
	total: number
	counts: number[]
	/** The GitLab part of each day in `counts`, set where GitLab events are added. */
	gitLabCounts?: number[]
}

/** Lower bounds of levels 1 to 8; a count below the first is level 0. */
export type ContributionLevelThresholds = readonly [
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
]

/** Week columns `[fromWeek, toWeek)` of the segment that starts on `start`. */
export interface YearSegment {
	start: string
	fromWeek: number
	toWeek: number
}

export interface ContributionDayCell {
	kind: 'day'
	date: string
	count: number
	gitLabCount?: number
	level: number
}

export type ContributionCell =
	| { kind: 'outside' }
	| { kind: 'future' }
	| ContributionDayCell

export interface DayTooltipCopy {
	noContributions: string
	contributionsOne: string
	contributionsMany: string
	tooltipSplit: string
}

/** `split` is set only on days with both GitHub and GitLab contributions. */
export interface DayTooltip {
	date: string
	count: string
	split?: string
}

/** Inclusive ISO dates, may span years. */
export interface ContributionPeriod {
	from: string
	to: string
}

export interface WeeklyTotal {
	weekStart: string
	total: number
}

/** Pushes, commits, merge requests opened, merge requests merged, approvals, issues opened, issues closed, comments, branch deletions, other. */
export type GitLabEventCounts = readonly number[]

/** GitLab event counts by ISO date, only for days with events. */
export type GitLabEventDays = Readonly<Record<string, GitLabEventCounts>>

/** Commit or pull request counts by ISO date, only for days with any. */
export type DayCounts = Readonly<Record<string, number>>

export interface PublicRepository {
	id: string
	nameWithOwner: string
	isFork: boolean
}

export type CountColumn =
	| 'commits'
	| 'pullRequests'
	| 'reviews'
	| 'issues'
	| 'repositories'

/** One contribution of a public repository on its calendar day; a commit contribution carries the day's commit count. */
export interface RepositoryContribution {
	repositoryId: string
	date: string
	column: CountColumn
	count: number
	pullRequest?: OpenedPullRequest
}

/** Inclusive Europe/Warsaw dates of one repository whose commit lists are fetched again. */
export interface HistoryWindow {
	repositoryId: string
	from: string
	to: string
}

export interface DatedCommit {
	date: string
	authoredDate: string
	commit: DayCommit
}

export interface FetchedHistory extends HistoryWindow {
	commits: DatedCommit[]
}

export type GitLabKind =
	| 'pushes'
	| 'mergeRequestsOpened'
	| 'mergeRequestsMerged'
	| 'approvals'
	| 'issuesOpened'
	| 'issuesClosed'
	| 'comments'
	| 'other'

/** Full oid and first line of the message. */
export type DayPanelCommit = readonly [string, string]

/** `title` and `opened` are missing for a pull request someone else opened. */
export interface DayPanelPullRequest {
	number: number
	title?: string
	opened?: string
	commits: DayPanelCommit[]
}

export interface DayPanelRepository {
	name: string
	counts: RepositoryDayCounts
	pullRequests: DayPanelPullRequest[]
	otherDayPullRequests: DayPanelPullRequest[]
	commits: DayPanelCommit[]
}

/** What the day detail shows below its header; without `splitUnavailable` the lines add up to the day's count. */
export interface DayPanel {
	repositories: DayPanelRepository[]
	rigtchFm?: { commits: number; pullRequests: number }
	otherPrivate?: number
	splitUnavailable?: true
	/** Non-zero GitLab event counts by `GitLabKind`. */
	gitLab?: Readonly<Record<string, number>>
}

/** Day panels by ISO date, for the days with anything to show. */
export type DayPanelYear = Record<string, DayPanel>
