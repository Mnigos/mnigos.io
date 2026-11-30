import { describe, expect, it } from 'vitest'
import type { ContributionYear } from './contribution.types'
import type { RepositoryDay } from './day-detail.schemas'
import { type DayPanelSources, getDayPanels } from './day-panel.helper'

const oid = 'a'.repeat(40)
const secondOid = 'b'.repeat(40)
const thirdOid = 'c'.repeat(40)

function makeSources(
	overrides: Partial<DayPanelSources> = {}
): DayPanelSources {
	return {
		names: {
			alpha: 'fixture/alpha',
			beta: 'fixture/beta',
			gamma: 'fixture/gamma',
		},
		days: {},
		gitLabDays: {},
		rigtchFmCommits: [{}, {}],
		rigtchFmPulls: [{}, {}],
		...overrides,
	}
}

function makeDay(overrides: Partial<RepositoryDay> = {}): RepositoryDay {
	return {
		counts: [0, 0, 0, 0, 0],
		pullRequests: [],
		commits: [],
		...overrides,
	}
}

function makeYear(counts: number[], gitLabCounts?: number[]): ContributionYear {
	return {
		year: 2026,
		total: counts.reduce((sum, count) => sum + count, 0),
		counts,
		gitLabCounts,
	}
}

describe('getDayPanels', () => {
	it('orders public repositories by all five counts, then by name for ties', () => {
		const sources = makeSources({
			days: {
				'2026-01-01': {
					beta: makeDay({ counts: [0, 0, 1, 0, 1] }),
					alpha: makeDay({ counts: [0, 0, 0, 2, 0] }),
					gamma: makeDay({ counts: [0, 0, 0, 0, 3] }),
				},
			},
		})

		expect(getDayPanels(makeYear([7]), sources)['2026-01-01']).toStrictEqual({
			repositories: [
				{
					name: 'fixture/gamma',
					counts: [0, 0, 0, 0, 3],
					pullRequests: [],
					otherDayPullRequests: [],
					commits: [],
				},
				{
					name: 'fixture/alpha',
					counts: [0, 0, 0, 2, 0],
					pullRequests: [],
					otherDayPullRequests: [],
					commits: [],
				},
				{
					name: 'fixture/beta',
					counts: [0, 0, 1, 0, 1],
					pullRequests: [],
					otherDayPullRequests: [],
					commits: [],
				},
			],
		})
	})

	it('nests only same-day commits under their opened pull request and keeps loose commits last', () => {
		const sources = makeSources({
			days: {
				'2026-01-01': {
					alpha: makeDay({ commits: [[thirdOid, 'Previous day', 7]] }),
				},
				'2026-01-02': {
					alpha: makeDay({
						counts: [9, 2, 0, 0, 0],
						pullRequests: [
							[7, 'First pull request'],
							[8, 'No commits today'],
						],
						commits: [
							[oid, 'Loose commit'],
							[secondOid, 'Linked commit', 7],
						],
					}),
				},
			},
		})

		expect(
			getDayPanels(makeYear([0, 11]), sources)['2026-01-02']
		).toStrictEqual({
			repositories: [
				{
					name: 'fixture/alpha',
					counts: [9, 2, 0, 0, 0],
					pullRequests: [
						{
							number: 7,
							title: 'First pull request',
							commits: [[secondOid, 'Linked commit']],
						},
						{ number: 8, title: 'No commits today', commits: [] },
					],
					otherDayPullRequests: [],
					commits: [[oid, 'Loose commit']],
				},
			],
		})
	})

	it('resolves other-day pull requests across years and scopes their number to the repository', () => {
		const sources = makeSources({
			days: {
				'2025-12-24': { alpha: makeDay({ pullRequests: [[7, 'Last year']] }) },
				'2026-01-01': {
					alpha: makeDay({ pullRequests: [[8, 'Yesterday']] }),
					beta: makeDay({ pullRequests: [[99, 'Another repository']] }),
				},
				'2026-01-02': {
					alpha: makeDay({
						counts: [4, 0, 0, 0, 0],
						commits: [
							[oid, 'Earlier year', 7],
							[secondOid, 'Earlier day', 8],
							[thirdOid, 'Someone else opened this', 99],
							[oid, 'Another commit', 8],
						],
					}),
				},
			},
		})

		expect(
			getDayPanels(makeYear([0, 4]), sources)['2026-01-02'].repositories[0]
		).toStrictEqual({
			name: 'fixture/alpha',
			counts: [4, 0, 0, 0, 0],
			pullRequests: [],
			commits: [],
			otherDayPullRequests: [
				{
					number: 7,
					title: 'Last year',
					opened: '24 Dec 2025',
					commits: [[oid, 'Earlier year']],
				},
				{
					number: 8,
					title: 'Yesterday',
					opened: '1 Jan',
					commits: [
						[secondOid, 'Earlier day'],
						[oid, 'Another commit'],
					],
				},
				{ number: 99, commits: [[thirdOid, 'Someone else opened this']] },
			],
		})
	})

	it('uses calendar-aligned public counts and all four rigtch maps for the private residual, excluding GitLab', () => {
		const sources = makeSources({
			days: {
				'2026-01-01': {
					alpha: makeDay({
						counts: [5, 2, 3, 4, 1],
						commits: [[oid, 'One listed commit']],
					}),
				},
			},
			rigtchFmCommits: [{ '2026-01-01': 7 }, { '2026-01-01': 11 }],
			rigtchFmPulls: [{ '2026-01-01': 13 }, { '2026-01-01': 17 }],
			gitLabDays: { '2026-01-01': [19, 500, 0, 0, 0, 0, 0, 0, 600, 0] },
		})
		const original = structuredClone(sources)
		const panel = getDayPanels(makeYear([105], [19]), sources)['2026-01-01']

		expect(panel.rigtchFm).toStrictEqual({ commits: 18, pullRequests: 30 })
		expect(panel.otherPrivate).toBe(23)
		expect(panel.gitLab).toStrictEqual({ pushes: 19 })
		expect(panel.splitUnavailable).toBeUndefined()
		expect(sources).toStrictEqual(original)
	})

	it('shows public and GitLab detail but hides both private lines when the parts exceed the calendar', () => {
		const sources = makeSources({
			days: { '2026-01-01': { alpha: makeDay({ counts: [3, 0, 0, 0, 0] }) } },
			rigtchFmCommits: [{ '2026-01-01': 2 }],
			gitLabDays: { '2026-01-01': [4, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
		})
		const panel = getDayPanels(makeYear([8], [4]), sources)['2026-01-01']

		expect(panel).toStrictEqual({
			repositories: [
				{
					name: 'fixture/alpha',
					counts: [3, 0, 0, 0, 0],
					pullRequests: [],
					otherDayPullRequests: [],
					commits: [],
				},
			],
			splitUnavailable: true,
			gitLab: { pushes: 4 },
		})
	})

	it('keeps an exact zero residual valid and omits zero private and rigtch lines', () => {
		expect(getDayPanels(makeYear([1]), makeSources())).toStrictEqual({
			'2026-01-01': { repositories: [], otherPrivate: 1 },
		})
		expect(
			getDayPanels(
				makeYear([2]),
				makeSources({ rigtchFmPulls: [{ '2026-01-01': 2 }] })
			)
		).toStrictEqual({
			'2026-01-01': {
				repositories: [],
				rigtchFm: { commits: 0, pullRequests: 2 },
			},
		})
	})

	it('keeps only non-zero counted GitLab kinds on a GitLab-only day', () => {
		const sources = makeSources({
			gitLabDays: {
				'2026-01-01': [2, 101, 3, 5, 7, 11, 13, 17, 103, 19],
				'2026-01-02': [0, 101, 0, 0, 0, 0, 0, 1, 103, 0],
			},
		})

		expect(getDayPanels(makeYear([77, 1], [77, 1]), sources)).toStrictEqual({
			'2026-01-01': {
				repositories: [],
				gitLab: {
					pushes: 2,
					mergeRequestsOpened: 3,
					mergeRequestsMerged: 5,
					approvals: 7,
					issuesOpened: 11,
					issuesClosed: 13,
					comments: 17,
					other: 19,
				},
			},
			'2026-01-02': { repositories: [], gitLab: { comments: 1 } },
		})
	})

	it.each([
		{
			label: 'commits and branch deletions only',
			events: [0, 101, 0, 0, 0, 0, 0, 0, 103, 0],
		},
		{ label: 'zero events', events: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
	])('omits the GitLab line for $label', ({ events }) => {
		const sources = makeSources({ gitLabDays: { '2026-01-01': events } })

		expect(getDayPanels(makeYear([1], [0]), sources)).toStrictEqual({
			'2026-01-01': { repositories: [], otherPrivate: 1 },
		})
	})

	it('omits empty days and retains public detail even when its calendar count is zero', () => {
		expect(getDayPanels(makeYear([0, 0]), makeSources())).toStrictEqual({})
		expect(
			getDayPanels(
				makeYear([0]),
				makeSources({
					days: {
						'2026-01-01': {
							alpha: makeDay({
								commits: [[oid, 'A listed commit outside the counted day']],
							}),
						},
					},
				})
			)['2026-01-01'].repositories[0].commits
		).toStrictEqual([[oid, 'A listed commit outside the counted day']])
	})

	it('returns only the requested year and preserves leap-day and December dates', () => {
		const sources = makeSources({
			days: {
				'2023-12-31': { alpha: makeDay() },
				'2024-02-29': { alpha: makeDay() },
				'2024-12-31': { alpha: makeDay() },
				'2025-01-01': { alpha: makeDay() },
			},
		})

		expect(
			Object.keys(getDayPanels({ year: 2024, total: 0, counts: [] }, sources))
		).toStrictEqual(['2024-02-29', '2024-12-31'])
	})
})
