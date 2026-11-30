import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import archive from './rigtch-fm-archive-pulls.snapshot.json'
import {
	fetchRigtchFmPullDays,
	RigtchFmResponseError,
} from './rigtch-fm-commits.client'
import monorepo from './rigtch-fm-pulls.snapshot.json'

const token = 'fixture-rigtch-pull-token'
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

afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

describe('fetchRigtchFmPullDays', () => {
	it('follows Link pages, filters the exact login and stores only sorted Warsaw date counts', async () => {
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
		const result = await fetchRigtchFmPullDays(token, request)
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
				`Bearer ${token}`
			)
		expect(JSON.stringify(result)).not.toMatch(/Private|branch|Mnigos|42/u)
		expect(fetch).not.toHaveBeenCalled()
	})

	it('returns empty counts for an empty list', async () => {
		const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]))
		expect(await fetchRigtchFmPullDays(token, request)).toEqual({
			days: {},
			tokenExpiration: undefined,
		})
	})

	it.each([401, 403, 404, 500])(
		'rejects HTTP %i without reading the response body',
		async status => {
			const response = new Response('Private fixture body', { status })
			const json = vi.spyOn(response, 'json')
			const text = vi.spyOn(response, 'text')
			const request = vi.fn<typeof fetch>().mockResolvedValue(response)
			const failure = await fetchRigtchFmPullDays(token, request).catch(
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

	it('discards partial counts when a later page fails without reading its body', async () => {
		const rejected = new Response('Private fixture body', { status: 403 })
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json([pull('2026-01-01T00:00:00Z')], {
					headers: { link: `<${pullsUrl}&page=2>; rel="next"` },
				})
			)
			.mockResolvedValueOnce(rejected)
		await expect(fetchRigtchFmPullDays(token, request)).rejects.toThrow(
			'HTTP 403'
		)
		expect(rejected.bodyUsed).toBe(false)
	})
})

describe('rigtch.fm pull snapshots', () => {
	it.each([
		{ snapshot: archive, timestamp: 'fetchedAt' },
		{ snapshot: monorepo, timestamp: 'generatedAt' },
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
