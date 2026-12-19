import { inspect } from 'node:util'
import { ZodError } from 'zod'
import type { DayCounts } from '../domain/contribution.types'
import commitArchive from './rigtch-fm-archive-commits.snapshot.json'
import pullArchive from './rigtch-fm-archive-pulls.snapshot.json'
import {
	fetchRigtchFmCommitDays,
	loadRigtchFmCommitYears,
	RigtchFmResponseError,
	fetchRigtchFmPullDays,
} from './rigtch-fm-commits.client'
import commitMonorepo from './rigtch-fm-commits.snapshot.json'
import pullMonorepo from './rigtch-fm-pulls.snapshot.json'

const token = 'test-rigtch-token'

const commitsUrl =
	'https://api.github.com/repos/Rigtch/rigtch.fm/commits?author=Mnigos&per_page=100'

function commit(date: string) {
	return {
		commit: { author: { date }, committer: { date: '2000-01-01T00:00:00Z' } },
	}
}

afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

describe('fetchRigtchFmCommitDays', () => {
	test('follows next links across three pages and counts author dates in Europe/Warsaw', async () => {
		const page2 = `${commitsUrl}&page=2`
		const page3 = `${commitsUrl}&page=3`
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json(
					[commit('2025-03-01T00:30:00+02:00'), commit('2025-02-28T23:00:00Z')],
					{
						headers: { link: `<${page3}>; rel="last", <${page2}>; rel="next"` },
					}
				)
			)
			.mockResolvedValueOnce(
				Response.json(
					[
						commit('2024-12-31T23:30:00-02:00'),
						commit('2025-03-01T23:30:00-02:00'),
					],
					{
						headers: {
							link: `<${commitsUrl}>; rel="prev", <${page3}>; rel="next"`,
						},
					}
				)
			)
			.mockResolvedValueOnce(
				Response.json([commit('2025-02-28T01:00:00Z')], {
					headers: {
						link: `<${page2}>; rel="prev", <${commitsUrl}>; rel="first"`,
					},
				})
			)

		expect(await fetchRigtchFmCommitDays(token, request)).toEqual({
			days: {
				'2025-01-01': 1,
				'2025-02-28': 2,
				'2025-03-01': 1,
				'2025-03-02': 1,
			},
			tokenExpiration: undefined,
		})
		expect(request.mock.calls.map(([url]) => url)).toEqual([
			commitsUrl,
			page2,
			page3,
		])
		for (const [, init] of request.mock.calls) {
			expect(init?.method ?? 'GET').toBe('GET')
			expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
				accept: 'application/vnd.github+json',
				authorization: `Bearer ${token}`,
				'x-github-api-version': '2022-11-28',
			})
		}
	})

	test.each([undefined, '2026-12-25 00:00:00 UTC'])(
		'returns only the first page expiration header %s',
		async expiration => {
			const request = vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(
					Response.json([commit('2025-01-01T00:00:00Z')], {
						headers: {
							link: `<${commitsUrl}&page=2>; rel="next"`,
							...(expiration === undefined
								? {}
								: { 'github-authentication-token-expiration': expiration }),
						},
					})
				)
				.mockResolvedValueOnce(
					Response.json([], {
						headers: {
							'github-authentication-token-expiration':
								'2027-01-01 00:00:00 UTC',
						},
					})
				)

			expect(await fetchRigtchFmCommitDays(token, request)).toEqual({
				days: { '2025-01-01': 1 },
				tokenExpiration: expiration,
			})
			expect(request).toHaveBeenCalledTimes(2)
		}
	)

	test('returns no days or expiration for an empty list', async () => {
		const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]))

		expect(await fetchRigtchFmCommitDays(token, request)).toEqual({
			days: {},
			tokenExpiration: undefined,
		})
		expect(request).toHaveBeenCalledTimes(1)
	})

	test.each([401, 403, 404, 500])(
		'throws only HTTP %i without reading the response body',
		async status => {
			const body = `private response ${token}`
			const response = new Response(body, { status })
			const json = vi.spyOn(response, 'json')
			const text = vi.spyOn(response, 'text')
			const request = vi.fn<typeof fetch>().mockResolvedValue(response)
			const failure = await fetchRigtchFmCommitDays(token, request).catch(
				(error: unknown) => error
			)

			expect(failure).toBeInstanceOf(RigtchFmResponseError)
			expect(failure).toHaveProperty('message', `HTTP ${status}`)
			expect(inspect(failure, { depth: Infinity })).not.toContain(body)
			expect(inspect(failure, { depth: Infinity })).not.toContain(token)
			expect(json).not.toHaveBeenCalled()
			expect(text).not.toHaveBeenCalled()
			expect(response.bodyUsed).toBe(false)
			expect(request).toHaveBeenCalledTimes(1)
		}
	)

	test('rejects an error on a later page without reading its body', async () => {
		const first = Response.json([commit('2025-01-01T00:00:00Z')], {
			headers: { link: `<${commitsUrl}&page=2>; rel="next"` },
		})
		const rejected = new Response('private response', { status: 403 })
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(first)
			.mockResolvedValueOnce(rejected)

		await expect(fetchRigtchFmCommitDays(token, request)).rejects.toThrow(
			RigtchFmResponseError
		)
		expect(rejected.bodyUsed).toBe(false)
	})

	test.each([
		{ name: 'a non-array page', page: { message: 'unexpected' } },
		{ name: 'a missing author', page: [{ commit: {} }] },
		{ name: 'a null author', page: [{ commit: { author: null } }] },
		{ name: 'an invalid timestamp', page: [commit('not-a-date')] },
	])('rejects $name with a schema error', async ({ page }) => {
		const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json(page))

		await expect(fetchRigtchFmCommitDays(token, request)).rejects.toThrow(
			ZodError
		)
	})
})

describe('loadRigtchFmCommitYears', () => {
	test('adds both snapshots on every date without fetching', () => {
		const request = vi
			.fn<typeof fetch>()
			.mockRejectedValue(new Error('Unexpected network request'))
		vi.stubGlobal('fetch', request)
		const years = loadRigtchFmCommitYears()
		const sources: readonly DayCounts[] = [
			commitArchive.days,
			commitMonorepo.days,
		]
		const expectedYears = [
			...new Set(
				sources.flatMap(days =>
					Object.keys(days).map(date => Number(date.slice(0, 4)))
				)
			),
		].toSorted((first, second) => first - second)

		expect(years.map(({ year }) => year)).toEqual(expectedYears)
		for (const { year, counts, total } of years) {
			const length =
				(Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000
			const expected = Array.from({ length }, (_, index) => {
				const date = new Date(Date.UTC(year, 0, index + 1))
					.toISOString()
					.slice(0, 10)

				return sources.reduce((sum, days) => sum + (days[date] ?? 0), 0)
			})
			expect(counts).toEqual(expected)
			expect(total).toBe(expected.reduce((sum, count) => sum + count, 0))
		}
		expect(request).not.toHaveBeenCalled()
	})
})

const pullToken = 'fixture-rigtch-pull-token'

const pullsUrl =
	'https://api.github.com/repos/Rigtch/rigtch.fm/pulls?state=all&per_page=100'

function pull(createdAt: string, login: string | null = 'Mnigos') {
	return {
		created_at: createdAt,
		user: login === null ? null : { login },
		number: 42,
		title: 'Private fixture title',
		body: 'Private fixture body',
		head: { ref: 'private-fixture-branch' },
	}
}

beforeEach(() => {
	vi.stubGlobal(
		'fetch',
		vi
			.fn<typeof fetch>()
			.mockRejectedValue(new Error('Unexpected network request'))
	)
})

describe('fetchRigtchFmPullDays', () => {
	test('follows Link pages, filters the exact login and stores only sorted Warsaw date counts', async () => {
		const secondUrl = `${pullsUrl}&page=2`
		const thirdUrl = `${pullsUrl}&page=3`
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json(
					[
						pull('2026-07-01T22:00:00Z'),
						pull('2026-07-01T21:59:59Z'),
						pull('2026-07-01T12:00:00Z', 'Other'),
						pull('2026-07-01T12:00:00Z', null),
						pull('2026-07-01T12:00:00Z', 'mnigos'),
					],
					{
						headers: {
							link: `<${thirdUrl}>; rel="last", <${secondUrl}>; rel="next"`,
							'github-authentication-token-expiration':
								'2027-01-01 00:00:00 UTC',
						},
					}
				)
			)
			.mockResolvedValueOnce(
				Response.json([pull('2025-12-31T23:00:00Z')], {
					headers: {
						link: `<${pullsUrl}>; rel="prev", <${thirdUrl}>; rel="next"`,
						'github-authentication-token-expiration': '2028-01-01 00:00:00 UTC',
					},
				})
			)
			.mockResolvedValueOnce(
				Response.json([pull('2026-07-01T23:30:00Z')], {
					headers: { link: `<${secondUrl}>; rel="prev"` },
				})
			)
		const result = await fetchRigtchFmPullDays(pullToken, request)
		expect(result).toEqual({
			days: { '2026-01-01': 1, '2026-07-01': 1, '2026-07-02': 2 },
			tokenExpiration: '2027-01-01 00:00:00 UTC',
		})
		expect(Object.keys(result.days)).toEqual([
			'2026-01-01',
			'2026-07-01',
			'2026-07-02',
		])
		expect(request.mock.calls.map(([url]) => url)).toEqual([
			pullsUrl,
			secondUrl,
			thirdUrl,
		])
		for (const [, init] of request.mock.calls)
			expect(new Headers(init?.headers).get('authorization')).toBe(
				`Bearer ${pullToken}`
			)
		expect(JSON.stringify(result)).not.toMatch(/Private|branch|Mnigos|42/u)
		expect(fetch).not.toHaveBeenCalled()
	})

	test('returns empty counts for an empty list', async () => {
		const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]))
		expect(await fetchRigtchFmPullDays(pullToken, request)).toEqual({
			days: {},
			tokenExpiration: undefined,
		})
	})

	test.each([401, 403, 404, 500])(
		'rejects HTTP %i without reading the response body',
		async status => {
			const response = new Response('Private fixture body', { status })
			const json = vi.spyOn(response, 'json')
			const text = vi.spyOn(response, 'text')
			const request = vi.fn<typeof fetch>().mockResolvedValue(response)
			const failure = await fetchRigtchFmPullDays(pullToken, request).catch(
				(error: unknown) => error
			)
			expect(failure).toBeInstanceOf(RigtchFmResponseError)
			expect(failure).toHaveProperty('message', `HTTP ${status}`)
			expect(inspect(failure, { depth: Infinity })).not.toMatch(
				/Private|fixture-rigtch-pull-token/u
			)
			expect(json).not.toHaveBeenCalled()
			expect(text).not.toHaveBeenCalled()
			expect(response.bodyUsed).toBe(false)
		}
	)

	test('discards partial counts when a later page fails without reading its body', async () => {
		const rejected = new Response('Private fixture body', { status: 403 })
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json([pull('2026-01-01T00:00:00Z')], {
					headers: { link: `<${pullsUrl}&page=2>; rel="next"` },
				})
			)
			.mockResolvedValueOnce(rejected)
		await expect(fetchRigtchFmPullDays(pullToken, request)).rejects.toThrow(
			'HTTP 403'
		)
		expect(rejected.bodyUsed).toBe(false)
	})
})

describe('rigtch.fm pull snapshots', () => {
	test.each([
		{ snapshot: pullArchive, timestamp: 'fetchedAt' },
		{ snapshot: pullMonorepo, timestamp: 'generatedAt' },
	])(
		'stores only an ISO generation timestamp and date to positive integer maps %#',
		({ snapshot, timestamp }) => {
			expect(Object.keys(snapshot).toSorted()).toEqual(
				['days', timestamp].toSorted()
			)
			const value =
				'generatedAt' in snapshot ? snapshot.generatedAt : snapshot.fetchedAt
			expect(Number.isNaN(Date.parse(value))).toBe(false)
			for (const [date, count] of Object.entries(snapshot.days)) {
				expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(
					date
				)
				expect(Number.isInteger(count)).toBe(true)
				expect(count).toBeGreaterThan(0)
			}
		}
	)
})
