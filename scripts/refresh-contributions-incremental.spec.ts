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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HistoryWindow } from '../src/modules/contributions/domain/contribution.types'
import type { DayDetailYear } from '../src/modules/contributions/domain/day-detail.schemas'
import * as snapshots from '../src/modules/contributions/infrastructure/contributions-snapshot.repository'
import { GitHubContributionsError } from '../src/modules/contributions/infrastructure/contributions.client'
import { RigtchFmResponseError } from '../src/modules/contributions/infrastructure/rigtch-fm-commits.client'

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
let directory: string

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
				await snapshots.readDayDetailSnapshot(join(directory, basename(path))),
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
	it('writes no file on an identical second API run and refreshes only recent history', async () => {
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
