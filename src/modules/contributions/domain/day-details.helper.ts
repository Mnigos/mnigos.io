import type {
	CountColumn,
	FetchedHistory,
	PublicRepository,
	RepositoryContribution,
} from './contribution.types'
import type {
	DayCommit,
	DayDetailYear,
	RepositoryDay,
	RepositoryDayCounts,
	RepositoryDays,
} from './day-detail.schemas'

export interface DayDetailMerge {
	current: RepositoryDays
	stored: RepositoryDays
	histories: readonly FetchedHistory[]
	publicIds: ReadonlySet<string>
	/** Set when a list was truncated, so a repository missing from it may still be public. */
	keepStored: boolean
}

const COLUMN_INDEX = {
	commits: 0,
	pullRequests: 1,
	reviews: 2,
	issues: 3,
	repositories: 4,
} as const satisfies Record<CountColumn, number>
const NO_COUNTS: RepositoryDayCounts = [0, 0, 0, 0, 0]

function getKeys(...records: (Record<string, unknown> | undefined)[]) {
	return [
		...new Set(records.flatMap(record => Object.keys(record ?? {}))),
	].toSorted()
}

function hasContent({ counts, pullRequests, commits }: RepositoryDay) {
	return (
		counts.some(count => count > 0) ||
		pullRequests.length > 0 ||
		commits.length > 0
	)
}

/** Adds up the contributions of one run per date and repository, with empty commit lists. */
export function groupRepositoryDays(
	contributions: readonly RepositoryContribution[]
) {
	const days: Record<string, Record<string, RepositoryDay>> = {}

	for (const {
		repositoryId,
		date,
		column,
		count,
		pullRequest,
	} of contributions) {
		const repositories = days[date] ?? {}
		const day: RepositoryDay = repositories[repositoryId] ?? {
			counts: [0, 0, 0, 0, 0],
			pullRequests: [],
			commits: [],
		}

		repositories[repositoryId] = day
		days[date] = repositories
		day.counts[COLUMN_INDEX[column]] += count
		if (pullRequest) day.pullRequests.push(pullRequest)
	}

	for (const repositories of Object.values(days))
		for (const day of Object.values(repositories))
			day.pullRequests.sort(([first], [second]) => first - second)

	return days satisfies RepositoryDays
}

/** Per repository and year, the dates whose commit lists are fetched: their counts changed since the stored run, or they fall on or after `recentFrom`. Forks are skipped because the calendar never counts their commits. */
export function getHistoryWindows(
	current: RepositoryDays,
	stored: RepositoryDays,
	repositories: readonly PublicRepository[],
	recentFrom: string
) {
	const withHistory = new Set(
		repositories.filter(({ isFork }) => !isFork).map(({ id }) => id)
	)
	const dates = new Map<string, string[]>()

	for (const date of getKeys(current, stored))
		for (const repositoryId of getKeys(current[date], stored[date])) {
			const now = current[date]?.[repositoryId]
			const before = stored[date]?.[repositoryId]
			const hasCommits =
				(now?.counts[0] ?? 0) > 0 || (before?.commits.length ?? 0) > 0
			const changed =
				(now?.counts ?? NO_COUNTS).join(',') !==
				(before?.counts ?? NO_COUNTS).join(',')

			if (
				withHistory.has(repositoryId) &&
				hasCommits &&
				(changed || date >= recentFrom)
			) {
				const key = `${repositoryId} ${date.slice(0, 4)}`

				dates.set(key, [...(dates.get(key) ?? []), date])
			}
		}

	return [...dates].map(([key, windowDates]) => ({
		repositoryId: key.split(' ')[0] ?? '',
		from: windowDates[0] ?? '',
		to: windowDates.at(-1) ?? '',
	}))
}

function getFetchedCommits(histories: readonly FetchedHistory[]) {
	const commits: Record<string, Record<string, DayCommit[]>> = {}

	for (const { repositoryId, from, to, commits: fetched } of histories)
		for (const { date, commit } of fetched.toSorted(
			(first, second) =>
				first.authoredDate.localeCompare(second.authoredDate) ||
				first.commit[0].localeCompare(second.commit[0])
		))
			if (date >= from && date <= to) {
				commits[date] ??= {}
				commits[date][repositoryId] = [
					...(commits[date][repositoryId] ?? []),
					commit,
				]
			}

	return commits
}

/** Counts and pull requests come from the current run, commit lists from the fetched windows or else the stored run. Repositories outside `publicIds` are dropped unless `keepStored`. */
export function mergeRepositoryDays({
	current,
	stored,
	histories,
	publicIds,
	keepStored,
}: DayDetailMerge) {
	const fetched = getFetchedCommits(histories)
	const merged: Record<string, Record<string, RepositoryDay>> = {}

	for (const date of getKeys(current, stored, fetched))
		for (const repositoryId of getKeys(
			current[date],
			stored[date],
			fetched[date]
		)) {
			const now = current[date]?.[repositoryId]
			const before = stored[date]?.[repositoryId]
			const covered = histories.some(
				history =>
					history.repositoryId === repositoryId &&
					date >= history.from &&
					date <= history.to
			)
			const day: RepositoryDay | undefined = publicIds.has(repositoryId)
				? {
						counts: now?.counts ?? NO_COUNTS,
						pullRequests: now?.pullRequests ?? [],
						commits: covered
							? (fetched[date]?.[repositoryId] ?? [])
							: (before?.commits ?? []),
					}
				: keepStored
					? before
					: undefined

			if (day && hasContent(day)) {
				merged[date] ??= {}
				merged[date][repositoryId] = day
			}
		}

	return merged satisfies RepositoryDays
}

/** One detail file per year with the names of only the repositories that year mentions. */
export function splitDayDetailYears(
	days: RepositoryDays,
	names: Readonly<Record<string, string>>,
	years: readonly number[]
) {
	return years.map(year => {
		const yearDays = Object.fromEntries(
			Object.entries(days).filter(([date]) => date.startsWith(`${year}-`))
		)
		const ids = getKeys(...Object.values(yearDays))

		return {
			year,
			detail: {
				repositories: Object.fromEntries(ids.map(id => [id, names[id] ?? ''])),
				days: yearDays,
			} satisfies DayDetailYear,
		}
	})
}
