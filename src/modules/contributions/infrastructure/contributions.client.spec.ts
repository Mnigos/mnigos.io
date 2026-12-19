import { inspect } from 'node:util'
import { graphql } from '@octokit/graphql'
import type { ContributionYear } from '../domain/contribution.types'
import { addDays } from '../domain/iso-date.helper'
import {
	fetchContributionYears,
	GitHubContributionsError,
	requestGitHub,
} from './contributions.client'
import snapshot from './contributions.snapshot.json'
import gitLabEvents from './gitlab-events.snapshot.json'

const token = 'test-token-123'

const gitLabYearTotals: Readonly<Record<number, number>> = {
	2021: 155,
	2022: 2887,
	2023: 1577,
	2024: 16,
}

const gitLabDailyCounts = new Map(
	Object.entries(gitLabEvents.days).map(([date, counts]) => [
		date,
		counts
			.filter((_, index) => index !== 1 && index !== 8)
			.reduce((sum, count) => sum + count, 0),
	])
)

function expectedCombinedYear(gitHubYear: ContributionYear) {
	const { year, total, counts } = gitHubYear
	const gitLabCounts = counts.map(
		(_, index) => gitLabDailyCounts.get(addDays(`${year}-01-01`, index)) ?? 0
	)

	return {
		year,
		total: total + (gitLabYearTotals[year] ?? 0),
		counts: counts.map((count, index) => count + (gitLabCounts[index] ?? 0)),
		gitLabCounts,
	}
}

function calendarResponse(year: number) {
	return {
		data: {
			viewer: {
				contributionsCollection: {
					contributionCalendar: {
						totalContributions: year * 10,
						weeks: [
							{
								contributionDays: [
									{ date: `${year - 1}-12-31`, contributionCount: 999 },
									{ date: `${year}-01-01`, contributionCount: 4 },
									...(year === 2024
										? [{ date: '2024-02-29', contributionCount: 13 }]
										: []),
									{ date: `${year}-03-01`, contributionCount: 9 },
									{ date: `${year}-12-31`, contributionCount: 31 },
									{ date: `${year + 1}-01-01`, contributionCount: 999 },
								],
							},
						],
					},
				},
			},
		},
	}
}

interface RequestBody {
	query: string
	variables: { from: string; to: string }
}

function readRequestBody(init: RequestInit | undefined) {
	if (typeof init?.body !== 'string') throw new Error('Expected a JSON body')
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the client under test writes this body
	return JSON.parse(init.body) as RequestBody
}

function stubCalendars() {
	const fetchMock = vi
		.fn<typeof fetch>()
		.mockImplementation(async (_url, init) => {
			const { variables } = readRequestBody(init)
			return Response.json(calendarResponse(Number(variables.from.slice(0, 4))))
		})
	vi.stubGlobal('fetch', fetchMock)
	return fetchMock
}

async function loadClientWithToken(value: string | undefined) {
	vi.resetModules()
	vi.stubEnv('GH_CONTRIBUTIONS_TOKEN', value)
	const client = await import('./contributions.client')
	const { env } = await import('./contributions.config')
	expect(env.GH_CONTRIBUTIONS_TOKEN).toBe(value || undefined)
	return client
}

beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(new Date('2026-01-01T00:30:00Z'))
	vi.stubEnv('GH_CONTRIBUTIONS_TOKEN', '')
	vi.stubEnv('GITHUB_TOKEN', '')
	vi.spyOn(console, 'info').mockImplementation(() => {})
	vi.spyOn(console, 'log').mockImplementation(() => {})
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'debug').mockImplementation(() => {})
})

afterEach(() => {
	try {
		for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const)
			expect(
				JSON.stringify(vi.mocked(console[method]).mock.calls)
			).not.toContain(token)
	} finally {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		vi.unstubAllEnvs()
		vi.useRealTimers()
	}
})

describe('fetchContributionYears', () => {
	test.each([
		{ year: 2024, days: 366, march1: 60 },
		{ year: 2025, days: 365, march1: 59 },
	])(
		'normalises $year to $days dates and preserves the API total',
		async ({ year, days, march1 }) => {
			stubCalendars()
			const { years } = await fetchContributionYears(token)
			const counts = Array.from({ length: days }, () => 0)
			counts[0] = 4
			if (year === 2024) counts[59] = 13
			counts[march1] = 9
			counts[days - 1] = 31

			expect(years.find(value => value.year === year)).toEqual({
				year,
				total: year * 10,
				counts,
			})
			expect(JSON.stringify(years)).not.toContain(token)
		}
	)

	test('requests every UTC year from 2021 through the current year with the token only in authorization', async () => {
		const fetchMock = stubCalendars()
		const { years } = await fetchContributionYears(token)

		expect(years.map(({ year }) => year)).toEqual([
			2021, 2022, 2023, 2024, 2025, 2026,
		])
		expect(fetchMock).toHaveBeenCalledTimes(6)
		for (const [index, [url, init]] of fetchMock.mock.calls.entries()) {
			const year = 2021 + index
			const headers = new Headers(init?.headers)
			expect(url).toBe('https://api.github.com/graphql')
			expect(init?.method).toBe('POST')
			expect(headers.get('authorization')).toBe(`bearer ${token}`)
			headers.delete('authorization')
			expect(headers.get('content-type')).toMatch(/^application\/json/u)
			expect(JSON.stringify([...headers])).not.toContain(token)
			expect(
				JSON.stringify({ ...init, headers: Object.fromEntries(headers), url })
			).not.toContain(token)
			const body = readRequestBody(init)
			expect(body.variables).toEqual({
				from: `${year}-01-01T00:00:00Z`,
				to: `${year}-12-31T23:59:59Z`,
			})
			expect(body.query).toContain('viewer')
			expect(body.query).toContain('totalContributions')
			expect(body.query).toContain('contributionDays')
		}
	})

	test.each([
		{
			name: 'present',
			expiration: '2026-12-25 00:00:00 UTC',
			laterExpiration: '2027-01-01 00:00:00 UTC',
		},
	])(
		'returns the first response expiration when it is $name',
		async ({ expiration, laterExpiration }) => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
					const { variables } = readRequestBody(init)
					const year = Number(variables.from.slice(0, 4))
					const header = year === 2021 ? expiration : laterExpiration

					return Response.json(calendarResponse(year), {
						headers:
							header === undefined
								? {}
								: { 'github-authentication-token-expiration': header },
					})
				})
			)

			const result = await fetchContributionYears(token)

			expect(result.tokenExpiration).toBe(expiration)
			expect(result.years).toHaveLength(6)
			expect(JSON.stringify(result)).not.toContain(token)
		}
	)

	test('returns undefined when no response has an expiration header', async () => {
		stubCalendars()
		const result = await fetchContributionYears(token)

		expect(result.tokenExpiration).toBeUndefined()
	})

	test('explains how to rotate a rejected token without exposing it', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockImplementation(async () =>
					Response.json({ message: 'Bad credentials' }, { status: 401 })
				)
		)

		const failure = await fetchContributionYears(token).catch(
			(error: unknown) => error
		)

		expect(failure).toBeInstanceOf(Error)
		expect(String(failure)).toBe(
			'GitHubContributionsError: GitHub contributions 2021: HTTP 401, GitHub rejected GH_CONTRIBUTIONS_TOKEN. Create a classic token with the read:user scope, store it with `gh secret set GH_CONTRIBUTIONS_TOKEN --repo Mnigos/mnigos.io`, then rerun the workflow (docs/deploy.md)'
		)
		expect(inspect(failure, { depth: Infinity })).not.toContain(token)
	})

	test.each([403, 500])(
		'throws HTTP %i without exposing the response body or token',
		async status => {
			vi.stubGlobal(
				'fetch',
				vi
					.fn<typeof fetch>()
					.mockImplementation(async () => new Response(token, { status }))
			)

			const failure = await fetchContributionYears(token).catch(
				(error: unknown) => error
			)
			expect(failure).toBeInstanceOf(Error)
			expect(String(failure)).toBe(
				`GitHubContributionsError: GitHub contributions 2021: HTTP ${status}`
			)
			expect(String(failure)).not.toContain(token)
		}
	)

	test('throws without the GraphQL error messages or the token', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockImplementation(async () =>
				Response.json({
					errors: [{ message: 'First failure' }, { message: 'Second failure' }],
				})
			)
		)
		const failure = await fetchContributionYears(token).catch(
			(error: unknown) => error
		)

		expect(failure).toBeInstanceOf(Error)
		expect(String(failure)).toContain('2021: GraphQL error')
		expect(inspect(failure, { depth: Infinity })).not.toContain('First failure')
		expect(String(failure)).not.toContain(token)
	})

	test('throws when a successful response has no calendar', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockImplementation(async () => Response.json({ data: null }))
		)

		await expect(fetchContributionYears(token)).rejects.toThrow(
			'no calendar in the response'
		)
	})

	test('throws GraphQL errors that come with partial data', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockImplementation(async () =>
				Response.json({
					...calendarResponse(2021),
					errors: [{ message: 'Partial calendar failure' }],
				})
			)
		)

		await expect(fetchContributionYears(token)).rejects.toThrow(
			'GitHub contributions 2021: GraphQL error'
		)
	})
})

describe('loadContributionYears', () => {
	test.each([undefined, ''])(
		'reads the snapshot and logs one line when the token is %s',
		async value => {
			vi.stubEnv('GITHUB_TOKEN', token)
			const { loadContributionYears } = await loadClientWithToken(value)
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockRejectedValue(new Error('Unexpected network request'))
			vi.stubGlobal('fetch', fetchMock)

			const years = await loadContributionYears()

			expect(years).toEqual(snapshot.years.map(expectedCombinedYear))
			expect(years.find(({ year }) => year === 2022)?.counts[31]).toBe(
				(snapshot.years.find(({ year }) => year === 2022)?.counts[31] ?? 0) + 47
			)
			expect(fetchMock).not.toHaveBeenCalled()
			expect(console.info).toHaveBeenCalledTimes(1)
			const [line] = vi.mocked(console.info).mock.calls
			expect(line).toHaveLength(1)
			expect(String(line?.[0])).toMatch(/snapshot/iu)
			expect(String(line?.[0])).toContain(snapshot.generatedAt)
		}
	)

	test('fetches with the token and logs all fetched year totals in one line', async () => {
		const { loadContributionYears } = await loadClientWithToken(token)
		const fetchMock = stubCalendars()
		const years = await loadContributionYears()

		expect(fetchMock).toHaveBeenCalledTimes(6)
		const gitHubYears = [2021, 2022, 2023, 2024, 2025, 2026].map(year => {
			const counts = Array.from({ length: year === 2024 ? 366 : 365 }, () => 0)
			counts[0] = 4
			if (year === 2024) counts[59] = 13
			counts[year === 2024 ? 60 : 59] = 9
			counts[counts.length - 1] = 31

			return { year, total: year * 10, counts }
		})
		expect(years).toEqual(gitHubYears.map(expectedCombinedYear))
		expect(years.find(({ year }) => year === 2022)?.counts[31]).toBe(47)
		expect(console.info).toHaveBeenCalledTimes(1)
		const [line] = vi.mocked(console.info).mock.calls
		expect(line).toHaveLength(1)
		expect(String(line?.[0])).toMatch(/fetched from GitHub/u)
		for (const { year, total } of gitHubYears)
			expect(String(line?.[0])).toContain(`${year}: ${total}`)
		expect(JSON.stringify(years)).not.toContain(token)
	})

	test('throws a failed token fetch without logging snapshot success', async () => {
		const { loadContributionYears } = await loadClientWithToken(token)
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockImplementation(async () => new Response(token, { status: 401 }))
		)

		const result = loadContributionYears()
		await expect(result).rejects.toThrow('HTTP 401')
		await expect(result).rejects.not.toThrow(token)
		expect(console.info).not.toHaveBeenCalled()
	})

	test('drops the Octokit error, so nothing from the response is kept', async () => {
		const { loadContributionYears } = await loadClientWithToken(token)
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockImplementation(
					async () => new Response('Server Error', { status: 500 })
				)
		)

		const failure = await loadContributionYears().catch(
			(error: unknown) => error
		)
		expect(failure).toBeInstanceOf(Error)
		expect(String(failure)).toMatch(
			/Error: GitHub contributions 2021: HTTP 500$/u
		)
		expect(failure).not.toHaveProperty('cause')
		expect(inspect(failure, { depth: Infinity })).not.toContain(token)
		expect(console.info).not.toHaveBeenCalled()
	})
})

function stubGitHubRequest(fetchMock: typeof fetch) {
	vi.stubGlobal('fetch', fetchMock)
	return graphql.defaults({ request: { fetch } })
}

describe('requestGitHub', () => {
	const label = 'Test GitHub request'
	const query = 'query { viewer { login } }'
	const data = { viewer: { login: 'example-user' } }
	const responseMessage = 'Private response details'

	test('retries one HTTP 502 and returns the successful response data', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json({ message: responseMessage }, { status: 502 })
			)
			.mockResolvedValueOnce(Response.json({ data }))
		const request = stubGitHubRequest(fetchMock)

		expect(await requestGitHub(request, label, query, {})).toEqual(data)
		expect(fetchMock).toHaveBeenCalledTimes(2)
	})

	test('retries one network error and returns the successful response data', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockRejectedValueOnce(new TypeError('Connection dropped'))
			.mockResolvedValueOnce(Response.json({ data }))
		const request = stubGitHubRequest(fetchMock)

		expect(await requestGitHub(request, label, query, {})).toEqual(data)
		expect(fetchMock).toHaveBeenCalledTimes(2)
	})

	test.each([
		{
			name: 'two HTTP 502 failures',
			response: () =>
				Response.json({ message: responseMessage }, { status: 502 }),
			reason: 'HTTP 502',
			requests: 2,
		},
		{
			name: 'an HTTP 401 failure',
			response: () =>
				Response.json({ message: responseMessage }, { status: 401 }),
			reason:
				'HTTP 401, GitHub rejected GH_CONTRIBUTIONS_TOKEN. Create a classic token with the read:user scope, store it with `gh secret set GH_CONTRIBUTIONS_TOKEN --repo Mnigos/mnigos.io`, then rerun the workflow (docs/deploy.md)',
			requests: 1,
		},
		{
			name: 'a GraphQL failure',
			response: () => Response.json({ errors: [{ message: responseMessage }] }),
			reason: 'GraphQL error',
			requests: 1,
		},
	])(
		'sanitizes $name after exactly $requests requests',
		async ({ response, reason, requests }) => {
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockImplementation(async () => response())
			const request = stubGitHubRequest(fetchMock)
			const failure = await requestGitHub(request, label, query, {}).catch(
				(error: unknown) => error
			)

			expect(fetchMock).toHaveBeenCalledTimes(requests)
			expect(failure).toBeInstanceOf(GitHubContributionsError)
			expect(inspect(failure, { depth: Infinity })).not.toContain(
				responseMessage
			)
			expect(failure).not.toHaveProperty('cause')
			expect(String(failure)).toBe(
				`GitHubContributionsError: ${label}: ${reason}`
			)
		}
	)
})
