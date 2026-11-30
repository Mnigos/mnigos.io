import { GraphqlResponseError, graphql } from '@octokit/graphql'
import type { RequestParameters } from '@octokit/graphql/types'
import type { ContributionYear } from '../domain/contribution.types'
import { addGitLabContributions } from '../domain/gitlab-contributions.helper'
import { getDayOfYear, getDaysInYear } from '../domain/iso-date.helper'
import { env } from './contributions.config'
import gitLabEvents from './gitlab-events.snapshot.json'

const FIRST_YEAR = 2021
export const TOKEN_EXPIRATION_HEADER = 'github-authentication-token-expiration'
const TOKEN_REJECTED =
	'GitHub rejected GH_CONTRIBUTIONS_TOKEN. Create a classic token with the read:user scope, store it with `gh secret set GH_CONTRIBUTIONS_TOKEN --repo Mnigos/mnigos.io`, then rerun the workflow (docs/deploy.md)'
const CALENDAR_QUERY = `query ($from: DateTime!, $to: DateTime!) {
	viewer {
		contributionsCollection(from: $from, to: $to) {
			contributionCalendar {
				totalContributions
				weeks { contributionDays { date contributionCount } }
			}
		}
	}
}`

interface ContributionDay {
	date: string
	contributionCount: number
}

interface CalendarQuery {
	viewer: {
		contributionsCollection: {
			contributionCalendar: {
				totalContributions: number
				weeks: { contributionDays: ContributionDay[] }[]
			}
		}
	}
}

/** Carries only fixed text, years and HTTP statuses, because GraphQL error messages echo repository names and the refresh logs are public. */
export class GitHubContributionsError extends Error {
	override name = 'GitHubContributionsError'
}

function describeFailure(error: unknown) {
	if (error instanceof GraphqlResponseError) return 'GraphQL error'
	if (
		error instanceof Error &&
		'response' in error &&
		error.response &&
		'status' in error
	)
		return error.status === 401
			? `HTTP 401, ${TOKEN_REJECTED}`
			: `HTTP ${String(error.status)}`
	return 'request failed'
}

/** A 5xx or a dropped connection is worth one more try; a GraphQL error or a 4xx is not. */
function isTransient(error: unknown) {
	if (error instanceof GraphqlResponseError) return false
	if (
		error instanceof Error &&
		'status' in error &&
		typeof error.status === 'number'
	)
		return error.status >= 500
	return true
}

/** A `nodes(ids:)` lookup answers a deleted or hidden id with `null` plus a NOT_FOUND error, which is an answer, not a failure. */
function isMissingNodesOnly<TData>(
	error: unknown
): error is GraphqlResponseError<TData> {
	return (
		error instanceof GraphqlResponseError &&
		Boolean(error.data) &&
		Boolean(error.errors?.length) &&
		(error.errors ?? []).every(
			({ type, path }) => type === 'NOT_FOUND' && path?.[0] === 'nodes'
		)
	)
}

/** Runs one GraphQL request, once more after a transient failure, and replaces any failure with a `GitHubContributionsError` that holds nothing from the response. */
export async function requestGitHub<TData>(
	request: typeof graphql,
	label: string,
	query: string,
	variables: RequestParameters,
	retries = 1
): Promise<TData> {
	try {
		return await request<TData>(query, variables)
	} catch (error) {
		if (isMissingNodesOnly<TData>(error)) return error.data
		if (retries > 0 && isTransient(error))
			return await requestGitHub(request, label, query, variables, retries - 1)
		throw new GitHubContributionsError(`${label}: ${describeFailure(error)}`)
	}
}

export function getContributionYearRange() {
	return Array.from(
		{ length: new Date().getUTCFullYear() - FIRST_YEAR + 1 },
		(_, index) => FIRST_YEAR + index
	)
}

async function fetchContributionYear(
	year: number,
	request: typeof graphql
): Promise<ContributionYear> {
	const data = await requestGitHub<CalendarQuery | null>(
		request,
		`GitHub contributions ${year}`,
		CALENDAR_QUERY,
		{ from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` }
	)
	const calendar = data?.viewer.contributionsCollection.contributionCalendar

	if (!calendar)
		throw new GitHubContributionsError(
			`GitHub contributions ${year}: no calendar in the response`
		)

	const counts = Array.from({ length: getDaysInYear(year) }, () => 0)

	for (const { date, contributionCount } of calendar.weeks.flatMap(
		week => week.contributionDays
	))
		if (date.startsWith(`${year}-`))
			counts[getDayOfYear(date)] = contributionCount

	return { year, total: calendar.totalContributions, counts }
}

/** One calendar year per request, from 2021 to the current year, with the token's expiration header if GitHub sent one. */
export async function fetchContributionYears(token: string) {
	const years = getContributionYearRange()
	const expirations: (string | undefined)[] = []

	const request = graphql.defaults({
		headers: { authorization: `bearer ${token}` },
		request: {
			fetch: async (...args: Parameters<typeof fetch>) => {
				const response = await fetch(...args)

				expirations.push(
					response.headers.get(TOKEN_EXPIRATION_HEADER) ?? undefined
				)
				return response
			},
		},
	})

	return {
		years: await Promise.all(
			years.map(async year => await fetchContributionYear(year, request))
		),
		tokenExpiration: expirations[0],
	}
}

/** The committed GitHub snapshot plus the GitLab snapshot per day, without any request. */
export async function loadSnapshotContributionYears() {
	const { default: snapshot } = await import('./contributions.snapshot.json')

	return {
		generatedAt: snapshot.generatedAt,
		years: addGitLabContributions(snapshot.years, gitLabEvents.days),
	}
}

/** GitHub contributions plus the GitLab snapshot per day. Fetches from GitHub when `GH_CONTRIBUTIONS_TOKEN` is set, so a failing fetch fails the build; otherwise reads the committed snapshot. */
export async function loadContributionYears(): Promise<ContributionYear[]> {
	const token = env.GH_CONTRIBUTIONS_TOKEN

	if (!token) {
		const { generatedAt, years } = await loadSnapshotContributionYears()

		console.info(
			`Contributions: GH_CONTRIBUTIONS_TOKEN is not set, using the snapshot generated at ${generatedAt}`
		)
		return years
	}

	const { years } = await fetchContributionYears(token)

	console.info(
		`Contributions: fetched from GitHub, ${years.map(({ year, total }) => `${year}: ${total}`).join(', ')}`
	)
	return addGitLabContributions(years, gitLabEvents.days)
}
