import { describe, expect, it } from 'vitest'
import { type DayDetailYear, dayDetailYearSchema } from './day-detail.schemas'

const day = {
	counts: [7, 1, 2, 3, 1],
	pullRequests: [[5, 'Fixture pull']],
	commits: [
		['a'.repeat(40), 'Fixture headline', 5],
		['b'.repeat(40), 'Unlinked'],
	],
} satisfies DayDetailYear['days'][string][string]

describe('dayDetailYearSchema', () => {
	it('accepts empty years and compact public detail with linked and unlinked commits', () => {
		const detail = {
			repositories: { R_FIXTURE: 'fixture/project' },
			days: { '2024-02-29': { R_FIXTURE: day } },
		}
		expect(dayDetailYearSchema.parse(detail)).toEqual(detail)
		expect(dayDetailYearSchema.parse({ repositories: {}, days: {} })).toEqual({
			repositories: {},
			days: {},
		})
	})

	it.each([
		{ ...day, counts: [-1, 0, 0, 0, 0] },
		{ ...day, counts: [1.5, 0, 0, 0, 0] },
		{ ...day, counts: [1, 0, 0, 0] },
		{ ...day, pullRequests: [[0, 'Invalid number']] },
		{ ...day, commits: [['short', 'Invalid oid']] },
		{ ...day, commits: [['g'.repeat(40), 'Non-hex oid']] },
		{ ...day, commits: [['a'.repeat(40), 'Invalid link', -1]] },
	])('rejects malformed compact detail %#', invalid => {
		expect(
			dayDetailYearSchema.safeParse({
				repositories: { R_FIXTURE: 'fixture/project' },
				days: { '2026-01-01': { R_FIXTURE: invalid } },
			}).success
		).toBe(false)
	})

	it.each(['2026-02-29', 'not-a-date'])('rejects invalid date %s', date => {
		expect(
			dayDetailYearSchema.safeParse({ repositories: {}, days: { [date]: {} } })
				.success
		).toBe(false)
	})
})
