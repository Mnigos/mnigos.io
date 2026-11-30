import { afterEach, describe, expect, it, vi } from 'vitest'
import * as route from '../../../pages/contributions/[year].json'
import type { RepositoryDay } from '../domain/day-detail.schemas'
import { loadContributionYears } from '../infrastructure/contributions.client'
import { loadDayPanelSources } from '../infrastructure/day-panel.query'
import { GET, getStaticPaths } from './day-panel.handler'

vi.mock('../infrastructure/contributions.client', () => ({
	loadContributionYears: vi.fn(),
}))
vi.mock('../infrastructure/day-panel.query', () => ({
	loadDayPanelSources: vi.fn(),
}))

interface RepositoryDayWithIdentity extends RepositoryDay {
	author: { email: string }
	issues: string[]
	reviews: string[]
}

afterEach(() => {
	vi.resetAllMocks()
	vi.unstubAllGlobals()
})

describe('day panel endpoint', () => {
	it('generates one static path per supplied grid year with that year as props', async () => {
		const years = [
			{ year: 2021, total: 0, counts: [] },
			{ year: 2024, total: 1, counts: [1] },
			{ year: 2027, total: 2, counts: [2] },
		]
		vi.mocked(loadContributionYears).mockResolvedValue(years)

		expect(await getStaticPaths()).toStrictEqual(
			years.map(contributionYear => ({
				params: { year: String(contributionYear.year) },
				props: { contributionYear },
			}))
		)
		expect(loadContributionYears).toHaveBeenCalledExactlyOnceWith()
		expect(loadDayPanelSources).not.toHaveBeenCalled()
	})

	it('generates no paths when there are no grid years', async () => {
		vi.mocked(loadContributionYears).mockResolvedValue([])

		expect(await getStaticPaths()).toStrictEqual([])
	})

	it('returns JSON containing public detail and private counts, without unused names or identity fields', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockRejectedValue(new Error('Unexpected network request'))
		vi.stubGlobal('fetch', fetchMock)
		const publicDay: RepositoryDayWithIdentity = {
			counts: [1, 1, 2, 3, 1],
			pullRequests: [[18, 'A public title']],
			commits: [['a'.repeat(40), 'A public headline', 18]],
			author: { email: 'secret@example.invalid' },
			issues: ['Hidden issue title'],
			reviews: ['Hidden review title'],
		}
		vi.mocked(loadDayPanelSources).mockReturnValue({
			names: {
				public: 'fixture/public-project',
				unused: 'private/hidden-project',
			},
			days: {
				'2025-12-31': {
					public: {
						counts: [0, 1, 0, 0, 0],
						pullRequests: [[17, 'Older pull request']],
						commits: [],
					},
				},
				'2026-01-01': { public: publicDay },
			},
			gitLabDays: {},
			rigtchFmCommits: [{ '2026-01-01': 2 }],
			rigtchFmPulls: [{ '2026-01-01': 1 }],
		})
		const context = {
			props: { contributionYear: { year: 2026, total: 15, counts: [15] } },
		}
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the handler only reads props from Astro's context
		const response = GET(context as Parameters<typeof GET>[0])
		const text = await response.text()

		expect(response.status).toBe(200)
		expect(response.headers.get('content-type')).toMatch(/^application\/json/u)
		expect(JSON.parse(text)).toStrictEqual({
			'2026-01-01': {
				repositories: [
					{
						name: 'fixture/public-project',
						counts: [1, 1, 2, 3, 1],
						pullRequests: [
							{
								number: 18,
								title: 'A public title',
								commits: [['a'.repeat(40), 'A public headline']],
							},
						],
						otherDayPullRequests: [],
						commits: [],
					},
				],
				rigtchFm: { commits: 2, pullRequests: 1 },
				otherPrivate: 4,
			},
		})
		for (const hidden of [
			'private/hidden-project',
			'secret@example.invalid',
			'author',
			'email',
			'Hidden issue title',
			'Hidden review title',
			'2025-12-31',
		])
			expect(text).not.toContain(hidden)
		expect(loadDayPanelSources).toHaveBeenCalledExactlyOnceWith()
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it('keeps the thin route wired to the handler exports', () => {
		expect(route.GET).toBe(GET)
		expect(route.getStaticPaths).toBe(getStaticPaths)
	})
})
