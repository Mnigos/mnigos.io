import { join } from 'node:path'
import { getCommitYears } from '../src/modules/contributions/domain/commit-days.helper'
import type { DayCounts } from '../src/modules/contributions/domain/contribution.types'
import type { RepositoryDays } from '../src/modules/contributions/domain/day-detail.schemas'
import {
	getHistoryWindows,
	groupRepositoryDays,
	mergeRepositoryDays,
	splitDayDetailYears,
} from '../src/modules/contributions/domain/day-details.helper'
import {
	addDays,
	getWarsawDate,
} from '../src/modules/contributions/domain/iso-date.helper'
import { describeTokenExpiration } from '../src/modules/contributions/domain/token-expiration.helper'
import {
	readDayDetailSnapshot,
	writeContributionSnapshot,
	writeDayCountsSnapshot,
	writeDayDetailSnapshot,
} from '../src/modules/contributions/infrastructure/contributions-snapshot.repository'
import {
	fetchContributionYears,
	GitHubContributionsError,
} from '../src/modules/contributions/infrastructure/contributions.client'
import { env } from '../src/modules/contributions/infrastructure/contributions.config'
import {
	fetchCommitHistories,
	fetchRepositoryContributions,
} from '../src/modules/contributions/infrastructure/day-details.client'
import { fetchPublicRepositoryNames } from '../src/modules/contributions/infrastructure/repository-visibility.client'
import {
	fetchRigtchFmCommitDays,
	fetchRigtchFmPullDays,
	RigtchFmResponseError,
} from '../src/modules/contributions/infrastructure/rigtch-fm-commits.client'

interface Annotation {
	message: string
	warn: boolean
}

interface RigtchFmSnapshot {
	label: string
	path: string
	permission: string
	fetchDays: (token: string) => Promise<{
		days: DayCounts
		tokenExpiration: string | undefined
	}>
}

const INFRASTRUCTURE_PATH = join(
	import.meta.dirname,
	'../src/modules/contributions/infrastructure'
)
const SNAPSHOT_PATH = join(INFRASTRUCTURE_PATH, 'contributions.snapshot.json')
/** Commit lists of recent days are fetched again on every run, because a pull request opened later links to earlier commits. */
const RECENT_DAYS = 35
const RIGTCH_FM_SNAPSHOTS: readonly RigtchFmSnapshot[] = [
	{
		label: 'commit',
		path: join(INFRASTRUCTURE_PATH, 'rigtch-fm-commits.snapshot.json'),
		permission: 'Contents',
		fetchDays: fetchRigtchFmCommitDays,
	},
	{
		label: 'pull request',
		path: join(INFRASTRUCTURE_PATH, 'rigtch-fm-pulls.snapshot.json'),
		permission: 'Pull requests',
		fetchDays: fetchRigtchFmPullDays,
	},
]

function getRigtchRepoTokenHelp(label: string, permission: string) {
	return `the rigtch.fm ${label} snapshot keeps its last numbers. Replace the repository secret RIGTCH_REPO_TOKEN with a fine-grained token with Contents and Pull requests read on Rigtch/rigtch.fm (${permission} is the one this request needs): \`gh secret set RIGTCH_REPO_TOKEN --repo Mnigos/mnigos.io\`, then rerun the workflow (docs/deploy.md)`
}

/** GitHub Actions turns a `::warning::` line into an annotation on the run summary. */
function annotate({ message, warn }: Annotation) {
	console.info(warn ? `::warning::${message}` : message)
}

/** A stack line of this repository's own code, after the message header is cut off. */
const FRAME_PATTERN = /^\s+at .*?\/((?:src|scripts)\/[\w./-]+\.ts):(\d+)/u

function getDayDetailPath(year: number) {
	return join(INFRASTRUCTURE_PATH, `day-details-${year}.snapshot.json`)
}

/** On a capped run a public repository may be missing from the lists, so the stored days are kept as they are and only repositories that went private or away are dropped. */
async function fetchDayDetails(token: string, years: readonly number[]) {
	const { viewerId, repositories, contributions, truncated } =
		await fetchRepositoryContributions(token)
	const stored = await Promise.all(
		years.map(async year => await readDayDetailSnapshot(getDayDetailPath(year)))
	)
	const storedDays: RepositoryDays = Object.fromEntries(
		stored.flatMap(({ days }) => Object.entries(days))
	)

	if (truncated) {
		const names = await fetchPublicRepositoryNames(
			[...new Set(stored.flatMap(({ repositories: ids }) => Object.keys(ids)))],
			token
		)
		const days = mergeRepositoryDays({
			current: storedDays,
			stored: storedDays,
			histories: [],
			publicIds: new Set(Object.keys(names)),
		})

		return { truncated, details: splitDayDetailYears(days, names, years) }
	}

	const current = groupRepositoryDays(contributions)
	const windows = getHistoryWindows(
		current,
		storedDays,
		repositories,
		addDays(getWarsawDate(new Date()), -RECENT_DAYS)
	)
	const histories = await fetchCommitHistories(windows, viewerId, token)
	const days = mergeRepositoryDays({
		current,
		stored: storedDays,
		histories,
		publicIds: new Set(repositories.map(({ id }) => id)),
	})
	const names = Object.fromEntries(
		repositories.map(({ id, nameWithOwner }) => [id, nameWithOwner] as const)
	)

	console.info(`Commit lists fetched for ${windows.length} repository years`)
	return { truncated, details: splitDayDetailYears(days, names, years) }
}

/** Fetches everything before it writes anything, so a failed request or a private repository leaves every file as it was. */
async function refreshGitHub(token: string) {
	const now = new Date()
	const { years, tokenExpiration } = await fetchContributionYears(token)
	const yearNumbers = years.map(({ year }) => year)
	const { truncated, details } = await fetchDayDetails(token, yearNumbers)
	const written = await writeContributionSnapshot(SNAPSHOT_PATH, years, now)

	for (const { year, total } of years) console.info(`${year}: ${total}`)
	console.info(written ? 'Snapshot updated' : 'Snapshot unchanged')

	const detailsWritten = await Promise.all(
		details.map(
			async ({ year, detail }) =>
				await writeDayDetailSnapshot(getDayDetailPath(year), detail)
		)
	)

	for (const [index, { year, detail }] of details.entries())
		console.info(
			`Day details ${year}: ${Object.keys(detail.days).length} days, ${detailsWritten[index] ? 'updated' : 'unchanged'}`
		)
	if (truncated)
		annotate({
			message:
				'A by-repository list reached 100 repositories, so the day details only dropped repositories that are now private or gone and kept every other day as it was this run',
			warn: true,
		})
	annotate(
		describeTokenExpiration('GH_CONTRIBUTIONS_TOKEN', tokenExpiration, now)
	)
}

async function refreshRigtchFm(
	{ label, path, permission, fetchDays }: RigtchFmSnapshot,
	token: string
) {
	try {
		const { days, tokenExpiration } = await fetchDays(token)
		const written = await writeDayCountsSnapshot(path, days, new Date())

		for (const { year, total } of getCommitYears([days]))
			console.info(`rigtch.fm ${label}s ${year}: ${total}`)
		console.info(
			`rigtch.fm ${label} snapshot ${written ? 'updated' : 'unchanged'}`
		)
		return { answered: true, tokenExpiration }
	} catch (error) {
		const reason =
			error instanceof RigtchFmResponseError
				? `GitHub answered ${error.message}`
				: 'the refresh failed'

		annotate({
			message: `rigtch.fm ${label}s: ${reason}, ${getRigtchRepoTokenHelp(label, permission)}`,
			warn: true,
		})
		return { answered: false, tokenExpiration: undefined }
	}
}

async function refreshRigtchFmSnapshots(token: string | undefined) {
	if (!token) {
		annotate({
			message: `RIGTCH_REPO_TOKEN is not set, ${getRigtchRepoTokenHelp('commit and pull request', 'Contents and Pull requests')}`,
			warn: true,
		})
		return
	}

	const results = await Promise.all(
		RIGTCH_FM_SNAPSHOTS.map(
			async snapshot => await refreshRigtchFm(snapshot, token)
		)
	)
	const answered = results.find(result => result.answered)

	if (answered)
		annotate(
			describeTokenExpiration(
				'RIGTCH_REPO_TOKEN',
				answered.tokenExpiration,
				new Date()
			)
		)
}

/** The error's class and the first line of this repository's code it passed through: a message can carry response text, a stack frame cannot. */
function describeUnexpected(error: unknown) {
	if (!(error instanceof Error)) return 'error'

	const name = /^\w+$/u.test(error.name) ? error.name : 'Error'
	const header = String(error)
	const frames = error.stack?.startsWith(header)
		? error.stack.slice(header.length).split('\n')
		: []
	const frame = frames
		.filter(line => !line.includes('node_modules'))
		.map(line => FRAME_PATTERN.exec(line))
		.find(match => match !== null)

	return frame ? `${name} at ${frame[1]}:${frame[2]}` : name
}

const token = env.GH_CONTRIBUTIONS_TOKEN

if (!token)
	throw new Error(
		'GH_CONTRIBUTIONS_TOKEN must be set: GH_CONTRIBUTIONS_TOKEN=$(gh auth token) bun <this script>'
	)

try {
	await refreshGitHub(token)
	await refreshRigtchFmSnapshots(env.RIGTCH_REPO_TOKEN)
} catch (error) {
	console.error(
		error instanceof GitHubContributionsError
			? error.message
			: `The contributions refresh failed with an unexpected ${describeUnexpected(error)}`
	)
	process.exitCode = 1
}
