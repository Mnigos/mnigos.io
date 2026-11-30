import { dayDetailYearSchema } from '../domain/day-detail.schemas'
import type { DayPanelSources } from '../domain/day-panel.helper'
import gitLabEvents from './gitlab-events.snapshot.json'
import archiveCommits from './rigtch-fm-archive-commits.snapshot.json'
import archivePulls from './rigtch-fm-archive-pulls.snapshot.json'
import monorepoCommits from './rigtch-fm-commits.snapshot.json'
import monorepoPulls from './rigtch-fm-pulls.snapshot.json'

/** A glob, so the file the refresh adds for a new year is read without a code change. */
const dayDetailFiles = import.meta.glob<unknown>(
	'./day-details-*.snapshot.json',
	{ eager: true, import: 'default' }
)

/** The committed snapshots behind the day panel, every year at once because a commit links to a pull request opened in another year. */
export function loadDayPanelSources(): DayPanelSources {
	const years = Object.values(dayDetailFiles).map(file =>
		dayDetailYearSchema.parse(file)
	)

	return {
		names: Object.fromEntries(
			years.flatMap(({ repositories }) => Object.entries(repositories))
		),
		days: Object.fromEntries(years.flatMap(({ days }) => Object.entries(days))),
		gitLabDays: gitLabEvents.days,
		rigtchFmCommits: [archiveCommits.days, monorepoCommits.days],
		rigtchFmPulls: [archivePulls.days, monorepoPulls.days],
	}
}
