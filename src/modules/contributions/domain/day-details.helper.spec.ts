import { describe, expect, it } from 'vitest'
import type {
	PublicRepository,
	RepositoryContribution,
} from './contribution.types'
import type { RepositoryDay, RepositoryDays } from './day-detail.schemas'
import {
	getHistoryWindows,
	groupRepositoryDays,
	mergeRepositoryDays,
	splitDayDetailYears,
} from './day-details.helper'

const oid = 'a'.repeat(40)
const repository: PublicRepository = {
	id: 'R_PUBLIC',
	nameWithOwner: 'fixture/project',
	isFork: false,
}
const recentFrom = '2026-10-26'

function day(commits = 1): RepositoryDay {
	return {
		counts: [commits, 0, 0, 0, 0],
		pullRequests: [],
		commits: [[oid, 'Fixture commit']],
	}
}

describe('groupRepositoryDays', () => {
	it('uses calendar counts independently of list lengths and keeps every contribution kind', () => {
		const contributions: RepositoryContribution[] = [
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'commits',
				count: 7,
			},
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'commits',
				count: 2,
			},
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'pullRequests',
				count: 1,
				pullRequest: [9, 'Ninth'],
			},
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'pullRequests',
				count: 1,
				pullRequest: [2, 'Second'],
			},
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'reviews',
				count: 3,
			},
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'issues',
				count: 4,
			},
			{
				repositoryId: repository.id,
				date: '2026-01-01',
				column: 'repositories',
				count: 1,
			},
			{
				repositoryId: 'R_OTHER',
				date: '2026-01-02',
				column: 'issues',
				count: 1,
			},
		]
		expect(groupRepositoryDays(contributions)).toEqual({
			'2026-01-01': {
				R_PUBLIC: {
					counts: [9, 2, 3, 4, 1],
					pullRequests: [
						[2, 'Second'],
						[9, 'Ninth'],
					],
					commits: [],
				},
			},
			'2026-01-02': {
				R_OTHER: { counts: [0, 0, 0, 1, 0], pullRequests: [], commits: [] },
			},
		})
	})
})

describe('getHistoryWindows', () => {
	it('groups changed and recent days by repository while excluding forks', () => {
		const stored: RepositoryDays = {
			'2026-01-01': { R_PUBLIC: day(2) },
			'2026-02-01': { R_PUBLIC: day(1) },
			'2026-10-25': { R_PUBLIC: day(1) },
			'2026-10-26': { R_PUBLIC: day(1) },
			'2026-11-30': { R_PUBLIC: day(1), R_FORK: day(9) },
		}
		const current = { ...stored, '2026-02-01': { R_PUBLIC: day(3) } }
		expect(
			getHistoryWindows(
				current,
				stored,
				[repository, { ...repository, id: 'R_FORK', isFork: true }],
				recentFrom
			)
		).toEqual([
			{ repositoryId: 'R_PUBLIC', from: '2026-02-01', to: '2026-11-30' },
		])
		expect(
			getHistoryWindows(stored, stored, [repository], '2027-01-01')
		).toEqual([])
	})

	it('keeps windows within each year and revisits a removed count to clear its stored commits', () => {
		const stored = {
			'2025-12-31': { R_PUBLIC: day() },
			'2026-01-01': { R_PUBLIC: day() },
		}
		expect(getHistoryWindows({}, stored, [repository], recentFrom)).toEqual([
			{ repositoryId: 'R_PUBLIC', from: '2025-12-31', to: '2025-12-31' },
			{ repositoryId: 'R_PUBLIC', from: '2026-01-01', to: '2026-01-01' },
		])
	})
})

describe('mergeRepositoryDays', () => {
	it('purges an absent repository from every year and drops empty dates', () => {
		const stored = {
			'2025-01-01': { R_REMOVED: day(), R_PUBLIC: day(2) },
			'2026-01-01': { R_REMOVED: day() },
		}
		const current = { '2025-01-01': { R_PUBLIC: day(2) } }
		expect(
			mergeRepositoryDays({
				current,
				stored,
				histories: [],
				publicIds: new Set(['R_PUBLIC']),
				keepStored: false,
			})
		).toEqual(current)
		expect(
			mergeRepositoryDays({
				current,
				stored,
				histories: [],
				publicIds: new Set(['R_PUBLIC']),
				keepStored: true,
			})
		).toEqual(stored)
	})

	it('replaces covered commit lists, keeps uncovered lists, and takes counts and PRs from the current run', () => {
		const stored = {
			'2026-01-01': { R_PUBLIC: day(7) },
			'2026-01-02': { R_PUBLIC: day(2) },
		}
		const current: RepositoryDays = {
			'2026-01-01': {
				R_PUBLIC: {
					...day(5),
					commits: [],
					pullRequests: [[4, 'Opened today']],
				},
			},
			'2026-01-02': { R_PUBLIC: { ...day(2), commits: [] } },
		}
		const merged = mergeRepositoryDays({
			current,
			stored,
			publicIds: new Set(['R_PUBLIC']),
			keepStored: false,
			histories: [
				{
					repositoryId: 'R_PUBLIC',
					from: '2026-01-01',
					to: '2026-01-01',
					commits: [
						{
							date: '2026-01-01',
							authoredDate: '2026-01-01T10:00:00Z',
							commit: ['c'.repeat(40), 'Later', 4],
						},
						{
							date: '2026-01-02',
							authoredDate: '2026-01-02T10:00:00Z',
							commit: ['d'.repeat(40), 'Outside'],
						},
						{
							date: '2026-01-01',
							authoredDate: '2026-01-01T09:00:00Z',
							commit: [oid, 'Earlier'],
						},
					],
				},
			],
		})
		expect(merged).toEqual({
			'2026-01-01': {
				R_PUBLIC: {
					counts: [5, 0, 0, 0, 0],
					pullRequests: [[4, 'Opened today']],
					commits: [
						[oid, 'Earlier'],
						['c'.repeat(40), 'Later', 4],
					],
				},
			},
			'2026-01-02': { R_PUBLIC: day(2) },
		})
		expect(
			mergeRepositoryDays({
				current,
				stored,
				publicIds: new Set(['R_PUBLIC']),
				keepStored: false,
				histories: [
					{
						repositoryId: 'R_PUBLIC',
						from: '2026-01-01',
						to: '2026-01-01',
						commits: [],
					},
				],
			})['2026-01-01']?.R_PUBLIC?.commits
		).toEqual([])
	})
})

describe('splitDayDetailYears', () => {
	it('uses current names by node id, includes only the repositories for that year and creates an empty new year', () => {
		const days = {
			'2025-12-31': { R_PUBLIC: day() },
			'2026-01-01': { R_OTHER: day() },
		}
		expect(
			splitDayDetailYears(
				days,
				{
					R_PUBLIC: 'fixture/renamed',
					R_OTHER: 'fixture/other',
					R_UNUSED: 'fixture/unused',
				},
				[2025, 2026, 2027]
			)
		).toEqual([
			{
				year: 2025,
				detail: {
					repositories: { R_PUBLIC: 'fixture/renamed' },
					days: { '2025-12-31': days['2025-12-31'] },
				},
			},
			{
				year: 2026,
				detail: {
					repositories: { R_OTHER: 'fixture/other' },
					days: { '2026-01-01': days['2026-01-01'] },
				},
			},
			{ year: 2027, detail: { repositories: {}, days: {} } },
		])
	})
})
