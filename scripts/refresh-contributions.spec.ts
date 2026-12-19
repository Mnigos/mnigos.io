import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	stat,
	utimes,
	writeFile,
} from 'node:fs/promises'
import { basename, join } from 'node:path'
import { inspect } from 'node:util'
import type { HistoryWindow } from '../src/modules/contributions/domain/contribution.types'
import type {
	RepositoryDay,
	DayDetailYear,
} from '../src/modules/contributions/domain/day-detail.schemas'
import * as snapshots from '../src/modules/contributions/infrastructure/contributions-snapshot.repository'
import { GitHubContributionsError } from '../src/modules/contributions/infrastructure/contributions.client'
import { RigtchFmResponseError } from '../src/modules/contributions/infrastructure/rigtch-fm-commits.client'

let directory: string

async function refreshWithToken(value?: string) {
	vi.doMock(
		'../src/modules/contributions/infrastructure/contributions.config',
		() => ({
			env: {
				GH_CONTRIBUTIONS_TOKEN: 'test-github-refresh-token',
				RIGTCH_REPO_TOKEN: value,
			},
		})
	)
	await import('./refresh-contributions')
}

async function refresh() {
	await import('./refresh-contributions')
}

describe('with mocked clients and snapshot writes', () => {
	const originalExitCode = process.exitCode
	const token = 'test-rigtch-refresh-token'
	const privateMessage = `private response https://example.test/private?token=${token}`
	const years = [{ year: 2025, total: 3, counts: [3] }]
	const fetchGitHub = vi
		.fn()
		.mockResolvedValue({ years, tokenExpiration: undefined })
	const fetchCommits = vi.fn()
	const fetchPulls = vi.fn()
	const fetchRepositories = vi.fn().mockResolvedValue({
		viewerId: 'test-viewer',
		repositories: [],
		contributions: [],
		truncated: false,
	})
	const fetchHistories = vi.fn().mockResolvedValue([])
	const fetchNames = vi.fn().mockResolvedValue({})
	const readDetail = vi.fn().mockResolvedValue({ repositories: {}, days: {} })
	const writeDetail = vi.fn().mockResolvedValue(false)
	const writeGitHub = vi.fn().mockResolvedValue(false)
	const writeCommits = vi.fn().mockResolvedValue(false)
	const request = vi.fn<typeof fetch>()

	function expectIsolatedFailure(warningCount: number, status?: number) {
		expect(fetchGitHub).toHaveBeenCalledTimes(1)
		expect(writeGitHub).toHaveBeenCalledTimes(1)
		expect(writeGitHub).toHaveBeenCalledWith(
			expect.stringContaining('contributions.snapshot.json'),
			years,
			expect.any(Date)
		)
		expect(writeCommits).not.toHaveBeenCalled()
		expect(request).not.toHaveBeenCalled()
		const lines = vi
			.mocked(console.info)
			.mock.calls.map(([line]) => String(line))
		const warnings = lines.filter(line => line.startsWith('::warning::'))
		expect(warnings).toHaveLength(warningCount)
		for (const warning of warnings) {
			expect(warning).toContain('RIGTCH_REPO_TOKEN')
			expect(warning).toContain(
				'gh secret set RIGTCH_REPO_TOKEN --repo Mnigos/mnigos.io'
			)
			expect(warning).toContain('docs/deploy.md')
			if (status !== undefined) expect(warning).toContain(`HTTP ${status}`)
		}
		expect(lines).toContain('2025: 3')
		expect(lines).toContain('Snapshot unchanged')
		expect(lines.join('\n')).not.toContain(privateMessage)
		expect(lines.join('\n')).not.toContain(token)
		expect(lines.join('\n')).not.toContain('https://')
	}

	beforeEach(() => {
		vi.resetModules()
		vi.clearAllMocks()
		request.mockRejectedValue(new Error('Unexpected network request'))
		vi.stubGlobal('fetch', request)
		vi.spyOn(console, 'info').mockImplementation(() => {})
		vi.spyOn(console, 'error').mockImplementation(() => {})
		vi.useFakeTimers()
		vi.setSystemTime(new Date('2026-11-30T12:00:00Z'))
		vi.doMock(
			'../src/modules/contributions/infrastructure/contributions.client',
			() => ({
				fetchContributionYears: fetchGitHub,
				GitHubContributionsError,
			})
		)
		vi.doMock(
			'../src/modules/contributions/infrastructure/day-details.client',
			() => ({
				fetchRepositoryContributions: fetchRepositories,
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
				fetchRigtchFmCommitDays: fetchCommits,
				fetchRigtchFmPullDays: fetchPulls,
				RigtchFmResponseError,
			})
		)
		vi.doMock(
			'../src/modules/contributions/infrastructure/contributions-snapshot.repository',
			() => ({
				writeContributionSnapshot: writeGitHub,
				writeDayCountsSnapshot: writeCommits,
				readDayDetailSnapshot: readDetail,
				writeDayDetailSnapshot: writeDetail,
			})
		)
	})

	afterEach(() => {
		process.exitCode = originalExitCode
		vi.useRealTimers()
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/contributions.config'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/contributions.client'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/day-details.client'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/repository-visibility.client'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/rigtch-fm-commits.client'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/contributions-snapshot.repository'
		)
	})

	describe('refresh-contributions rigtch.fm failure isolation', () => {
		test.each([undefined, ''])(
			'keeps the snapshot when RIGTCH_REPO_TOKEN is %s',
			async value => {
				await refreshWithToken(value)

				expect(fetchCommits).not.toHaveBeenCalled()
				expect(fetchPulls).not.toHaveBeenCalled()
				expectIsolatedFailure(1)
			}
		)

		test.each([401, 403, 404, 500])(
			'keeps the snapshot and warns with only HTTP %i',
			async status => {
				fetchCommits.mockRejectedValueOnce(new RigtchFmResponseError(status))
				fetchPulls.mockRejectedValueOnce(new RigtchFmResponseError(status))

				await refreshWithToken(token)

				expect(fetchCommits).toHaveBeenCalledWith(token)
				expect(fetchPulls).toHaveBeenCalledWith(token)
				expectIsolatedFailure(2, status)
			}
		)

		test.each([new Error(privateMessage), privateMessage])(
			'keeps the snapshot without logging a thrown value %#',
			async failure => {
				fetchCommits.mockRejectedValueOnce(failure)
				fetchPulls.mockRejectedValueOnce(failure)

				await refreshWithToken(token)

				expect(fetchCommits).toHaveBeenCalledWith(token)
				expect(fetchPulls).toHaveBeenCalledWith(token)
				expectIsolatedFailure(2)
			}
		)
	})

	const publicDay: RepositoryDay = {
		counts: [3, 0, 0, 0, 0],
		pullRequests: [],
		commits: [['a'.repeat(40), 'Fixture headline']],
	}
	const publicRepository = {
		id: 'R_PUBLIC',
		nameWithOwner: 'fixture/renamed',
		isFork: false,
	}

	describe('refresh-contributions day detail', () => {
		test.each(['list', 'history', 'unexpected'])(
			'writes nothing and logs only safe text after a %s failure',
			async stage => {
				const failure =
					stage === 'unexpected'
						? new Error(privateMessage)
						: new GitHubContributionsError(
								'GitHub day details: a private repository is in a public list, nothing was written'
							)
				if (stage === 'list') fetchRepositories.mockRejectedValueOnce(failure)
				else fetchHistories.mockRejectedValueOnce(failure)
				await refreshWithToken(token)
				expect(writeGitHub).not.toHaveBeenCalled()
				expect(writeDetail).not.toHaveBeenCalled()
				expect(writeCommits).not.toHaveBeenCalled()
				expect(fetchCommits).not.toHaveBeenCalled()
				expect(fetchPulls).not.toHaveBeenCalled()
				expect(console.error).toHaveBeenCalledWith(
					stage === 'unexpected'
						? 'The contributions refresh failed with an unexpected Error'
						: failure.message
				)
				expect(
					JSON.stringify(vi.mocked(console.error).mock.calls)
				).not.toContain(privateMessage)
				expect(process.exitCode).toBe(1)
			}
		)

		test.each([false, true])(
			'purges absent repositories after complete lists and private or gone ones after a truncated one, truncated %s',
			async truncated => {
				const stored = {
					repositories: {
						R_REMOVED: 'fixture/removed',
						R_PUBLIC: 'fixture/old-name',
					},
					days: {
						'2025-01-01': { R_REMOVED: publicDay, R_PUBLIC: publicDay },
						'2025-01-02': { R_REMOVED: publicDay },
					},
				}
				readDetail.mockResolvedValueOnce(stored)
				fetchNames.mockResolvedValueOnce({ R_PUBLIC: 'fixture/renamed' })
				fetchRepositories.mockResolvedValueOnce({
					viewerId: 'VIEWER',
					repositories: [publicRepository],
					contributions: [
						{
							repositoryId: 'R_PUBLIC',
							date: '2025-01-01',
							column: 'commits',
							count: 3,
						},
					],
					truncated,
				})
				await refreshWithToken()
				expect(writeGitHub).toHaveBeenCalledTimes(1)
				expect(writeDetail).toHaveBeenCalledWith(
					expect.stringContaining('day-details-2025.snapshot.json'),
					{
						repositories: { R_PUBLIC: 'fixture/renamed' },
						days: { '2025-01-01': { R_PUBLIC: publicDay } },
					}
				)
				const lines = vi
					.mocked(console.info)
					.mock.calls.map(([line]) => String(line))
				expect(
					lines.some(
						line =>
							line.includes('100 repositories') &&
							line.startsWith('::warning::')
					)
				).toBe(truncated)
				expect(lines.join('\n')).not.toMatch(/fixture\//u)
			}
		)

		test('requests the recent boundary without unchanged old days or fork history', async () => {
			fetchGitHub.mockResolvedValueOnce({
				years: [{ year: 2026, total: 14, counts: [14] }],
				tokenExpiration: undefined,
			})
			readDetail.mockResolvedValueOnce({
				repositories: { R_PUBLIC: 'fixture/renamed' },
				days: {
					'2026-01-01': { R_PUBLIC: publicDay },
					'2026-10-25': { R_PUBLIC: publicDay },
					'2026-10-26': { R_PUBLIC: publicDay },
				},
			})
			fetchRepositories.mockResolvedValueOnce({
				viewerId: 'VIEWER',
				repositories: [
					publicRepository,
					{ ...publicRepository, id: 'R_FORK', isFork: true },
				],
				contributions: [
					{
						repositoryId: 'R_PUBLIC',
						date: '2026-01-01',
						column: 'commits',
						count: 3,
					},
					{
						repositoryId: 'R_PUBLIC',
						date: '2026-10-25',
						column: 'commits',
						count: 3,
					},
					{
						repositoryId: 'R_PUBLIC',
						date: '2026-10-26',
						column: 'commits',
						count: 3,
					},
					{
						repositoryId: 'R_FORK',
						date: '2026-11-30',
						column: 'commits',
						count: 5,
					},
				],
				truncated: false,
			})
			await refreshWithToken()
			expect(fetchHistories).toHaveBeenCalledWith(
				[{ repositoryId: 'R_PUBLIC', from: '2026-10-26', to: '2026-10-26' }],
				'VIEWER',
				'test-github-refresh-token'
			)
		})

		test('keeps only the pull snapshot after a 403 and names the required permission', async () => {
			fetchCommits.mockResolvedValueOnce({
				days: { '2026-01-01': 2 },
				tokenExpiration: undefined,
			})
			fetchPulls.mockRejectedValueOnce(new RigtchFmResponseError(403))
			await refreshWithToken(token)
			expect(writeCommits).toHaveBeenCalledTimes(1)
			expect(writeCommits).toHaveBeenCalledWith(
				expect.stringContaining('rigtch-fm-commits.snapshot.json'),
				{ '2026-01-01': 2 },
				expect.any(Date)
			)
			expect(
				writeCommits.mock.calls.some(([path]) =>
					String(path).endsWith('rigtch-fm-pulls.snapshot.json')
				)
			).toBe(false)
			expect(console.info).toHaveBeenCalledWith(
				expect.stringMatching(
					/::warning::rigtch.fm pull requests:.*HTTP 403.*RIGTCH_REPO_TOKEN.*Pull requests/u
				)
			)
		})

		test('passes only date counts to the rigtch.fm pull snapshot writer', async () => {
			fetchCommits.mockResolvedValueOnce({
				days: {},
				tokenExpiration: undefined,
			})
			fetchPulls.mockResolvedValueOnce({
				days: { '2026-07-02': 3 },
				tokenExpiration: undefined,
			})
			await refreshWithToken(token)
			expect(writeCommits).toHaveBeenCalledWith(
				expect.stringContaining('rigtch-fm-pulls.snapshot.json'),
				{ '2026-07-02': 3 },
				expect.any(Date)
			)
		})
	})
})

describe('with stored day details and capped lists', () => {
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
						{
							id: 'R_NEW',
							nameWithOwner: 'fixture/new-project',
							isFork: false,
						},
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
		test('removes private and gone repositories from every year, renames by id and keeps all other stored days without taking capped contributions', async () => {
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

		test('writes nothing when the visibility check fails', async () => {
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
})

describe('with a failing day detail fetch', () => {
	const originalExitCode = process.exitCode
	const fetchRepositories = vi.fn()

	beforeEach(() => {
		vi.resetModules()
		vi.clearAllMocks()
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockRejectedValue(new Error('Unexpected network request'))
		)
		vi.spyOn(console, 'info').mockImplementation(() => {})
		vi.spyOn(console, 'error').mockImplementation(() => {})
		vi.doMock(
			'../src/modules/contributions/infrastructure/contributions.config',
			() => ({ env: { GH_CONTRIBUTIONS_TOKEN: 'test-github-refresh-token' } })
		)
		vi.doMock(
			'../src/modules/contributions/infrastructure/contributions.client',
			() => ({
				fetchContributionYears: vi
					.fn()
					.mockResolvedValue({ years: [], tokenExpiration: undefined }),
				GitHubContributionsError,
			})
		)
		vi.doMock(
			'../src/modules/contributions/infrastructure/day-details.client',
			() => ({
				fetchRepositoryContributions: fetchRepositories,
				fetchCommitHistories: vi.fn(),
			})
		)
	})

	afterEach(() => {
		process.exitCode = originalExitCode
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/contributions.config'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/contributions.client'
		)
		vi.doUnmock(
			'../src/modules/contributions/infrastructure/day-details.client'
		)
	})

	describe('refresh-contributions unexpected failures', () => {
		test.each([
			[
				'a message with a URL and a stack line',
				() =>
					new TypeError(
						'fixture/private-project https://example.test/scripts/private-project.ts:42\n    at leak (/x/scripts/private-project.ts:7:1)'
					),
				'TypeError',
			],
			[
				'a throwing class getter',
				() =>
					Object.defineProperty(new Error('fixture/private-project'), 'name', {
						get: () => {
							throw new Error('fixture/private-project from a getter')
						},
					}),
				'error',
			],
			[
				'a non-string class',
				() => Object.assign(new Error('x'), { name: ['TypeError'] }),
				'error',
			],
			[
				'a hostile proxy',
				() =>
					new Proxy(
						{},
						{
							getPrototypeOf: () => {
								throw new Error('fixture/private-project from a proxy')
							},
						}
					),
				'error',
			],
		])(
			'logs only a fixed sentence and the class for %s',
			async (_case, makeFailure, label) => {
				fetchRepositories.mockRejectedValueOnce(makeFailure())
				await refresh()
				expect(vi.mocked(console.error)).toHaveBeenCalledWith(
					`The contributions refresh failed with an unexpected ${label}`
				)
				expect(
					JSON.stringify(vi.mocked(console.error).mock.calls)
				).not.toContain('private-project')
				expect(process.exitCode).toBe(1)
			}
		)
	})
})

describe('with temporary snapshot files', () => {
	const years = [{ year: 2026, total: 6, counts: [3, 3] }]
	const repository = {
		id: 'R_FIXTURE',
		nameWithOwner: 'fixture/project',
		isFork: false,
	}
	const dates = ['2026-01-01', '2026-11-30']
	const fetchHistories = vi.fn(async (windows: HistoryWindow[]) =>
		windows.map(window => ({
			...window,
			commits: dates.map(date => ({
				date,
				authoredDate: `${date}T12:00:00Z`,
				commit: ['a'.repeat(40), 'Fixture headline'],
			})),
		}))
	)

	beforeEach(async () => {
		await mkdir('/tmp/MNG-31', { recursive: true })
		directory = await mkdtemp('/tmp/MNG-31/refresh-tests-')
		vi.resetModules()
		vi.clearAllMocks()
		vi.useFakeTimers()
		vi.setSystemTime(new Date('2026-11-30T12:00:00Z'))
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockRejectedValue(new Error('Unexpected network request'))
		)
		vi.spyOn(console, 'info').mockImplementation(() => {})
		vi.spyOn(console, 'error').mockImplementation(() => {})
		vi.doMock(
			'../src/modules/contributions/infrastructure/contributions.config',
			() => ({ env: { GH_CONTRIBUTIONS_TOKEN: 'fixture-token' } })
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
					repositories: [repository],
					contributions: dates.map(date => ({
						repositoryId: repository.id,
						date,
						column: 'commits',
						count: 3,
					})),
					truncated: false,
				}),
				fetchCommitHistories: fetchHistories,
			})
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
				...snapshots,
				readDayDetailSnapshot: async (path: string) =>
					await snapshots.readDayDetailSnapshot(
						join(directory, basename(path))
					),
				writeDayDetailSnapshot: async (path: string, detail: DayDetailYear) =>
					await snapshots.writeDayDetailSnapshot(
						join(directory, basename(path)),
						detail
					),
				writeContributionSnapshot: async (
					path: string,
					value: typeof years,
					now: Date
				) =>
					await snapshots.writeContributionSnapshot(
						join(directory, basename(path)),
						value,
						now
					),
			})
		)
		await writeFile(
			join(directory, 'contributions.snapshot.json'),
			JSON.stringify({ generatedAt: '2020-01-01T00:00:00Z', years: [] })
		)
	})

	afterEach(async () => {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		vi.useRealTimers()
		for (const module of [
			'contributions.config',
			'contributions.client',
			'day-details.client',
			'rigtch-fm-commits.client',
			'contributions-snapshot.repository',
		])
			vi.doUnmock(`../src/modules/contributions/infrastructure/${module}`)
		await rm(directory, { recursive: true, force: true })
	})

	describe('refresh-contributions incremental files', () => {
		test('writes no file on an identical second API run and refreshes only recent history', async () => {
			await import('./refresh-contributions')
			const entries = await readdir(directory)
			const files = entries.toSorted()
			expect(files).toEqual([
				'contributions.snapshot.json',
				'day-details-2026.snapshot.json',
			])
			const before = await Promise.all(
				files.map(async file => {
					const path = join(directory, file)
					const oldTime = new Date('2000-01-01T00:00:00Z')
					await utimes(path, oldTime, oldTime)
					return {
						file,
						content: await readFile(path, 'utf-8'),
						modified: await stat(path),
					}
				})
			)
			vi.resetModules()
			await import('./refresh-contributions')
			await Promise.all(
				before.map(async ({ file, content, modified }) => {
					const path = join(directory, file)
					expect(await readFile(path, 'utf-8')).toBe(content)
					const after = await stat(path)
					expect(after.mtimeMs).toBe(modified.mtimeMs)
				})
			)
			expect(fetchHistories).toHaveBeenNthCalledWith(
				2,
				[{ repositoryId: repository.id, from: '2026-11-30', to: '2026-11-30' }],
				'FIXTURE_VIEWER',
				'fixture-token'
			)
			expect(console.error).not.toHaveBeenCalled()
			expect(fetch).not.toHaveBeenCalled()
		})
	})
})
