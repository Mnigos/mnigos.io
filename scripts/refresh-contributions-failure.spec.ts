import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GitHubContributionsError } from '../src/modules/contributions/infrastructure/contributions.client'

const originalExitCode = process.exitCode
const fetchRepositories = vi.fn()

async function refresh() {
	await import('./refresh-contributions')
}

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
	vi.doUnmock('../src/modules/contributions/infrastructure/day-details.client')
})

describe('refresh-contributions unexpected failures', () => {
	it.each([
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
			() =>
				Object.assign(new Error('x'), { name: ['fixture/private-project'] }),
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
			expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
				'private-project'
			)
			expect(process.exitCode).toBe(1)
		}
	)
})
