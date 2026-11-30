import type {
	ContributionYear,
	DayCounts,
	DayPanel,
	DayPanelCommit,
	DayPanelRepository,
	DayPanelYear,
	GitLabEventDays,
} from './contribution.types'
import type { RepositoryDay, RepositoryDays } from './day-detail.schemas'
import { formatShortDate } from './day-tooltip.helper'
import { GITLAB_KIND_COLUMNS } from './gitlab-contributions.helper'
import { addDays, getDayOfYear } from './iso-date.helper'

/** Every year of public day detail and the counts the day panel adds next to it. */
export interface DayPanelSources {
	names: Readonly<Record<string, string>>
	days: RepositoryDays
	gitLabDays: GitLabEventDays
	rigtchFmCommits: readonly DayCounts[]
	rigtchFmPulls: readonly DayCounts[]
}

interface OpenedOn {
	date: string
	title: string
}

/** Pull requests by `<repository id>#<number>`, so a commit on another day finds the title and date. */
function getOpenedPullRequests(days: RepositoryDays) {
	const opened = new Map<string, OpenedOn>()

	for (const [date, repositories] of Object.entries(days))
		for (const [repositoryId, { pullRequests }] of Object.entries(repositories))
			for (const [number, title] of pullRequests)
				opened.set(`${repositoryId}#${number}`, { date, title })

	return opened
}

function toPanelRepository(
	[repositoryId, day]: [string, RepositoryDay],
	date: string,
	{ names }: DayPanelSources,
	opened: ReadonlyMap<string, OpenedOn>
): DayPanelRepository {
	const openedToday = new Set(day.pullRequests.map(([number]) => number))
	const linked = new Map<number, DayPanelCommit[]>()
	const loose: DayPanelCommit[] = []

	for (const [oid, headline, number] of day.commits)
		if (number === undefined) loose.push([oid, headline])
		else linked.set(number, [...(linked.get(number) ?? []), [oid, headline]])

	return {
		name: names[repositoryId] ?? '',
		counts: day.counts,
		pullRequests: day.pullRequests.map(([number, title]) => ({
			number,
			title,
			commits: linked.get(number) ?? [],
		})),
		otherDayPullRequests: [...linked]
			.filter(([number]) => !openedToday.has(number))
			.map(([number, commits]) => {
				const other = opened.get(`${repositoryId}#${number}`)

				return other
					? {
							number,
							title: other.title,
							opened: formatShortDate(other.date, date),
							commits,
						}
					: { number, commits }
			}),
		commits: loose,
	}
}

function getSize({ counts }: DayPanelRepository) {
	return counts.reduce((sum, count) => sum + count, 0)
}

/** `undefined` unless a counted kind is above zero, so a day of branch deletions only shows no GitLab row. */
function getGitLabKinds(gitLabDays: GitLabEventDays, date: string) {
	const events = gitLabDays[date] ?? []
	const kinds = Object.entries(GITLAB_KIND_COLUMNS).flatMap(
		([kind, column]) => {
			const count = events[column] ?? 0

			return count > 0 ? [[kind, count] as const] : []
		}
	)

	return kinds.length > 0 ? Object.fromEntries(kinds) : undefined
}

function sumDays(sources: readonly DayCounts[], date: string) {
	return sources.reduce((sum, days) => sum + (days[date] ?? 0), 0)
}

/** The rest of GitHub's count after the public and rigtch.fm lines is private work; below zero the parts do not fit the count, so only the public lines show. */
function getPanel(
	date: string,
	gitHubCount: number,
	sources: DayPanelSources,
	opened: ReadonlyMap<string, OpenedOn>
): DayPanel {
	const repositories = Object.entries(sources.days[date] ?? {})
		.map(entry => toPanelRepository(entry, date, sources, opened))
		.toSorted(
			(first, second) =>
				getSize(second) - getSize(first) ||
				first.name.localeCompare(second.name)
		)
	const publicCount = repositories.reduce(
		(sum, repository) => sum + getSize(repository),
		0
	)
	const rigtchFm = {
		commits: sumDays(sources.rigtchFmCommits, date),
		pullRequests: sumDays(sources.rigtchFmPulls, date),
	}
	const otherPrivate =
		gitHubCount - publicCount - rigtchFm.commits - rigtchFm.pullRequests
	const gitLab = getGitLabKinds(sources.gitLabDays, date)

	return {
		repositories,
		...(otherPrivate < 0
			? { splitUnavailable: true }
			: {
					...(rigtchFm.commits + rigtchFm.pullRequests > 0 && { rigtchFm }),
					...(otherPrivate > 0 && { otherPrivate }),
				}),
		...(gitLab && { gitLab }),
	}
}

/** One panel per day of `year` with a count or public detail, keyed by ISO date. */
export function getDayPanels(
	{ year, counts, gitLabCounts }: ContributionYear,
	sources: DayPanelSources
) {
	const opened = getOpenedPullRequests(sources.days)
	const dates = [
		...new Set([
			...counts.flatMap((count, dayOfYear) =>
				count > 0 ? [addDays(`${year}-01-01`, dayOfYear)] : []
			),
			...Object.keys(sources.days).filter(date => date.startsWith(`${year}-`)),
		]),
	].toSorted()

	return Object.fromEntries(
		dates.map(date => {
			const dayOfYear = getDayOfYear(date)
			const gitHubCount =
				(counts[dayOfYear] ?? 0) - (gitLabCounts?.[dayOfYear] ?? 0)

			return [date, getPanel(date, gitHubCount, sources, opened)]
		})
	) satisfies DayPanelYear
}
