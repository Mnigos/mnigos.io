import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GitHubContributionsError } from '../src/modules/contributions/infrastructure/contributions.client'
import { RigtchFmResponseError } from '../src/modules/contributions/infrastructure/rigtch-fm-commits.client'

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
const readDetail = vi.fn().mockResolvedValue({ repositories: {}, days: {} })
const writeDetail = vi.fn().mockResolvedValue(false)
const writeGitHub = vi.fn().mockResolvedValue(false)
const writeCommits = vi.fn().mockResolvedValue(false)
const request = vi.fn<typeof fetch>()

async function refreshWithToken(value: string | undefined) {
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
