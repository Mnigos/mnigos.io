import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
	DayDetailYear,
	RepositoryDay,
} from '../src/modules/contributions/domain/day-detail.schemas'
import { GitHubContributionsError } from '../src/modules/contributions/infrastructure/contributions.client'
import { RigtchFmResponseError } from '../src/modules/contributions/infrastructure/rigtch-fm-commits.client'

const originalExitCode = process.exitCode
const token = 'fixture-capped-token'
const years = [2025, 2026].map(year => ({ year, total: 9, counts: [9] }))
const names = {
	R_RENAMED: 'fixture/new-name',
	R_UNLISTED: 'fixture/still-public',
}
const day: RepositoryDay = {
	counts: [2, 1, 3, 2, 1],
	pullRequests: [[17, 'Fixture pull title']],
	commits: [
		['a'.repeat(40), 'Fixture linked headline', 17],
		['b'.repeat(40), 'Fixture unlinked headline'],
	],
}
const otherDay: RepositoryDay = {
	counts: [0, 0, 1, 0, 0],
	pullRequests: [],
	commits: [],
}
const stored = [2025, 2026].map<DayDetailYear>(year => ({
	repositories: {
		R_RENAMED: 'fixture/old-name',
		R_UNLISTED: 'fixture/still-public',
		R_PRIVATE: 'fixture/now-private',
		R_GONE: 'fixture/deleted',
	},
	days: Object.fromEntries<Record<string, RepositoryDay>>([
		[
			`${year}-01-01`,
			{
				R_RENAMED: day,
				R_UNLISTED: otherDay,
				R_PRIVATE: day,
				R_GONE: day,
			},
		],
		[`${year}-01-02`, { R_PRIVATE: day, R_GONE: day }],
		[`${year}-11-30`, { R_UNLISTED: day }],
	]),
}))
const fetchNames = vi.fn()
const fetchHistories = vi.fn()
const readDetail = vi.fn()
const writeDetail = vi.fn().mockResolvedValue(false)
const writeGitHub = vi.fn().mockResolvedValue(false)

beforeEach(() => {
	vi.resetModules()
	vi.clearAllMocks()
	vi.useFakeTimers()
	vi.setSystemTime(new Date('2026-11-30T12:00:00Z'))
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected request'))
	)
	for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const)
		vi.spyOn(console, method).mockImplementation(() => {})
	fetchNames.mockResolvedValue(names)
	readDetail.mockResolvedValueOnce(stored[0]).mockResolvedValueOnce(stored[1])
	vi.doMock(
		'../src/modules/contributions/infrastructure/contributions.config',
		() => ({ env: { GH_CONTRIBUTIONS_TOKEN: token } })
	)
	vi.doMock(
		'../src/modules/contributions/infrastructure/contributions.client',
		() => ({
			GitHubContributionsError,
			fetchContributionYears: vi
				.fn()
				.mockResolvedValue({ years, tokenExpiration: undefined }),
		})
	)
	vi.doMock(
		'../src/modules/contributions/infrastructure/day-details.client',
		() => ({
			fetchRepositoryContributions: vi.fn().mockResolvedValue({
				viewerId: 'FIXTURE_VIEWER',
				repositories: [
					{
						id: 'R_RENAMED',
						nameWithOwner: 'fixture/list-name',
						isFork: false,
					},
					{ id: 'R_NEW', nameWithOwner: 'fixture/new-project', isFork: false },
				],
				contributions: [
					{
						repositoryId: 'R_RENAMED',
						date: '2025-01-01',
						column: 'commits',
						count: 99,
					},
					{
						repositoryId: 'R_RENAMED',
						date: '2026-12-01',
						column: 'commits',
						count: 8,
					},
					{
						repositoryId: 'R_NEW',
						date: '2026-11-30',
						column: 'commits',
						count: 5,
					},
				],
				truncated: true,
			}),
			fetchCommitHistories: fetchHistories,
		})
	)
	vi.doMock(
		'../src/modules/contributions/infrastructure/repository-visibility.client',
		() => ({ fetchPublicRepositoryNames: fetchNames })
	)
	vi.doMock(
		'../src/modules/contributions/infrastructure/rigtch-fm-commits.client',
		() => ({
			RigtchFmResponseError,
			fetchRigtchFmCommitDays: vi.fn(),
			fetchRigtchFmPullDays: vi.fn(),
		})
	)
	vi.doMock(
		'../src/modules/contributions/infrastructure/contributions-snapshot.repository',
		() => ({
			readDayDetailSnapshot: readDetail,
			writeDayDetailSnapshot: writeDetail,
			writeContributionSnapshot: writeGitHub,
			writeDayCountsSnapshot: vi.fn(),
		})
	)
})

afterEach(() => {
	try {
		for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const) {
			const printed = inspect(vi.mocked(console[method]).mock.calls)
			expect(printed).not.toContain('fixture/')
			expect(printed).not.toContain(token)
			expect(printed).not.toContain('Fixture pull title')
			expect(printed).not.toContain('Fixture linked headline')
		}
		expect(fetch).not.toHaveBeenCalled()
	} finally {
		process.exitCode = originalExitCode
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		vi.useRealTimers()
		for (const module of [
			'contributions.config',
			'contributions.client',
			'day-details.client',
			'repository-visibility.client',
			'rigtch-fm-commits.client',
			'contributions-snapshot.repository',
		])
			vi.doUnmock(`../src/modules/contributions/infrastructure/${module}`)
	}
})

describe('refresh-contributions capped lists', () => {
	it('removes private and gone repositories from every year, renames by id and keeps all other stored days without taking capped contributions', async () => {
		await import('./refresh-contributions')

		expect(readDetail).toHaveBeenCalledTimes(2)
		for (const year of [2025, 2026])
			expect(readDetail).toHaveBeenCalledWith(
				expect.stringContaining(`day-details-${year}.snapshot.json`)
			)
		expect(fetchNames).toHaveBeenCalledExactlyOnceWith(
			['R_RENAMED', 'R_UNLISTED', 'R_PRIVATE', 'R_GONE'],
			token
		)
		expect(writeDetail).toHaveBeenCalledTimes(2)
		for (const year of [2025, 2026])
			expect(writeDetail).toHaveBeenCalledWith(
				expect.stringContaining(`day-details-${year}.snapshot.json`),
				{
					repositories: names,
					days: {
						[`${year}-01-01`]: { R_RENAMED: day, R_UNLISTED: otherDay },
						[`${year}-11-30`]: { R_UNLISTED: day },
					},
				}
			)
		expect(fetchHistories).not.toHaveBeenCalled()
		expect(writeGitHub).toHaveBeenCalledExactlyOnceWith(
			expect.stringContaining('contributions.snapshot.json'),
			years,
			expect.any(Date)
		)
		expect(console.error).not.toHaveBeenCalled()
		expect(console.info).toHaveBeenCalledWith(
			expect.stringMatching(/::warning::.*100 repositories/u)
		)
	})

	it('writes nothing when the visibility check fails', async () => {
		fetchNames.mockRejectedValueOnce(
			new GitHubContributionsError('GitHub repository check: GraphQL error')
		)
		await import('./refresh-contributions')

		expect(fetchNames).toHaveBeenCalledTimes(1)
		expect(writeGitHub).not.toHaveBeenCalled()
		expect(writeDetail).not.toHaveBeenCalled()
		expect(fetchHistories).not.toHaveBeenCalled()
		expect(console.error).toHaveBeenCalledExactlyOnceWith(
			'GitHub repository check: GraphQL error'
		)
		expect(process.exitCode).toBe(1)
	})
})
