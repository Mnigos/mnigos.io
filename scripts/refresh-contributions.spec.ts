import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepositoryDay } from '../src/modules/contributions/domain/day-detail.schemas'
import { GitHubContributionsError } from '../src/modules/contributions/infrastructure/contributions.client'
import { RigtchFmResponseError } from '../src/modules/contributions/infrastructure/rigtch-fm-commits.client'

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
	const lines = vi.mocked(console.info).mock.calls.map(([line]) => String(line))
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
	vi.doUnmock('../src/modules/contributions/infrastructure/day-details.client')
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
	it.each([undefined, ''])(
		'keeps the snapshot when RIGTCH_REPO_TOKEN is %s',
		async value => {
			await refreshWithToken(value)

			expect(fetchCommits).not.toHaveBeenCalled()
			expect(fetchPulls).not.toHaveBeenCalled()
			expectIsolatedFailure(1)
		}
	)

	it.each([401, 403, 404, 500])(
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

	it.each([new Error(privateMessage), privateMessage])(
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
	it('falls back to a fixed word when reading the error class itself fails', async () => {
		const failure = new Error('fixture/private-project')
		Object.defineProperty(failure, 'name', {
			get: () => {
				throw new Error('fixture/private-project from a getter')
			},
		})
		fetchRepositories.mockRejectedValueOnce(failure)
		await refreshWithToken(token)
		expect(vi.mocked(console.error)).toHaveBeenCalledWith(
			'The contributions refresh failed with an unexpected error'
		)
		expect(process.exitCode).toBe(1)
	})

	it('names only the class of an unexpected error, never its message or stack', async () => {
		const failure = new TypeError(
			'fixture/private-project https://example.test/scripts/private-project.ts:42\n    at leak (/x/scripts/private-project.ts:7:1)'
		)
		fetchRepositories.mockRejectedValueOnce(failure)
		await refreshWithToken(token)
		const printed = JSON.stringify(vi.mocked(console.error).mock.calls)
		expect(printed).not.toContain('private-project')
		expect(printed).toMatch(
			/unexpected TypeError( at (?:src|scripts)\/[\w./-]+\.ts:\d+)?"/u
		)
	})

	it.each(['list', 'history', 'unexpected'])(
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
			expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
				privateMessage
			)
			expect(process.exitCode).toBe(1)
		}
	)

	it.each([false, true])(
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
						line.includes('100 repositories') && line.startsWith('::warning::')
				)
			).toBe(truncated)
			expect(lines.join('\n')).not.toMatch(/fixture\//u)
		}
	)

	it('requests the recent boundary without unchanged old days or fork history', async () => {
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

	it('keeps only the pull snapshot after a 403 and names the required permission', async () => {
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

	it('passes only date counts to the rigtch.fm pull snapshot writer', async () => {
		fetchCommits.mockResolvedValueOnce({ days: {}, tokenExpiration: undefined })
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
