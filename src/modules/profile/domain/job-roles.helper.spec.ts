import { describe, expect, it } from 'vitest'
import { PROFILE } from '../content/profile.content'
import {
	formatRange,
	getRoleAt,
	getRoleLines,
	getRolePeriods,
} from './job-roles.helper'
import type { Job } from './profile.schemas'

function makeJob(roles: Job['roles'], period: Job['period']): Job {
	return {
		company: 'Example',
		roles,
		period,
		description: 'Fixture job',
		groups: [],
	}
}

const PROMOTED = makeJob(
	[
		{ title: 'Lead', start: '2026-12' },
		{ title: 'Engineer', start: '2025-06' },
	],
	{ start: '2025-06' }
)

describe('getRolePeriods', () => {
	it('ends an earlier role in the month the next one starts', () => {
		expect(getRolePeriods(PROMOTED)).toStrictEqual([
			{ title: 'Lead', start: '2026-12' },
			{ title: 'Engineer', start: '2025-06', end: '2026-12' },
		])
	})

	it('ends the newest role with the job', () => {
		const job = makeJob([{ title: 'Engineer', start: '2021-08' }], {
			start: '2021-08',
			end: '2024-03',
		})

		expect(getRolePeriods(job)).toStrictEqual([
			{ title: 'Engineer', start: '2021-08', end: '2024-03' },
		])
	})
})

describe('getRoleAt', () => {
	it.each([
		{ month: '2025-06', title: 'Engineer' },
		{ month: '2026-11', title: 'Engineer' },
		{ month: '2026-12', title: 'Lead' },
		{ month: '2027-05', title: 'Lead' },
		{ month: '2025-05', title: undefined },
	])('holds $title in $month', ({ month, title }) => {
		expect(getRoleAt(PROMOTED, month)).toBe(title)
	})
})

describe('formatRange', () => {
	it.each([
		{ start: '2025-06', end: '2026-12', expected: '06.2025 to 12.2026' },
		{ start: '2026-12', end: undefined, expected: '12.2026 to now' },
	])('formats $start to $end', ({ start, end, expected }) => {
		expect(formatRange(start, end)).toBe(expected)
	})
})

describe('getRoleLines', () => {
	it('dates each role when the job has several', () => {
		expect(getRoleLines(PROMOTED)).toStrictEqual([
			'Lead · 12.2026 to now',
			'Engineer · 06.2025 to 12.2026',
		])
	})

	it('pins the approved PROFILE role lines', () => {
		expect(PROFILE.jobs.map(getRoleLines)).toStrictEqual([
			[
				'Lead Product Engineer · 12.2026 to now',
				'Fullstack Developer · 06.2025 to 12.2026',
			],
			['Frontend Developer'],
			['Software Engineer'],
		])
	})
})
