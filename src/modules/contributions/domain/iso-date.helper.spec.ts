import { describe, expect, it } from 'vitest'
import {
	addDays,
	getDayOfYear,
	getDaysInYear,
	getWarsawDate,
} from './iso-date.helper'

describe('addDays', () => {
	it.each([
		['2025-01-01', 0, '2025-01-01'],
		['2025-01-31', 1, '2025-02-01'],
		['2024-02-28', 1, '2024-02-29'],
		['2024-02-29', 1, '2024-03-01'],
		['2025-03-01', -1, '2025-02-28'],
		['2025-01-01', -1, '2024-12-31'],
		['2024-12-31', 1, '2025-01-01'],
		['2025-03-29', 2, '2025-03-31'],
		['2025-10-25', 2, '2025-10-27'],
	])('adds %s by %i days to get %s', (date, days, expected) => {
		expect(addDays(date, days)).toBe(expected)
	})
})

describe('getDayOfYear', () => {
	it.each([
		['2025-01-01', 0],
		['2024-02-29', 59],
		['2024-03-01', 60],
		['2025-03-01', 59],
		['2024-12-31', 365],
		['2025-12-31', 364],
	])('indexes %s at %i from Jan 1', (date, expected) => {
		expect(getDayOfYear(date)).toBe(expected)
	})
})

describe('getDaysInYear', () => {
	it.each([
		[2023, 365],
		[2024, 366],
		[2000, 366],
		[2100, 365],
	])('counts %i as %i days', (year, expected) => {
		expect(getDaysInYear(year)).toBe(expected)
	})
})

describe('getWarsawDate', () => {
	it.each([
		['2026-01-15T22:59:59Z', '2026-01-15'],
		['2026-01-15T23:00:00Z', '2026-01-16'],
		['2026-07-15T21:59:59Z', '2026-07-15'],
		['2026-07-15T22:00:00Z', '2026-07-16'],
		['2026-03-29T00:59:59Z', '2026-03-29'],
		['2026-03-29T01:00:00Z', '2026-03-29'],
		['2026-03-28T22:30:00Z', '2026-03-28'],
		['2026-03-29T22:30:00Z', '2026-03-30'],
		['2026-10-25T00:59:59Z', '2026-10-25'],
		['2026-10-25T01:00:00Z', '2026-10-25'],
		['2026-10-24T22:30:00Z', '2026-10-25'],
		['2026-10-25T22:30:00Z', '2026-10-25'],
		['2026-12-31T22:59:59Z', '2026-12-31'],
		['2026-12-31T23:00:00Z', '2027-01-01'],
		['2026-07-16T00:15:00+03:00', '2026-07-15'],
	])('buckets %s on Warsaw date %s', (instant, expected) => {
		expect(getWarsawDate(instant)).toBe(expected)
		expect(getWarsawDate(new Date(instant))).toBe(expected)
	})
})
