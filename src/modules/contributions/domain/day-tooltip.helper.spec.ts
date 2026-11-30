import { describe, expect, it } from 'vitest'
import type { DayTooltipCopy } from './contribution.types'
import { getDayTooltip } from './day-tooltip.helper'

const copy: DayTooltipCopy = {
	contributionsOne: '{n} contribution',
	contributionsMany: '{n} contributions',
	noContributions: 'No contributions',
	tooltipSplit: 'GitHub {github} · GitLab {gitlab}',
}

describe('getDayTooltip', () => {
	it.each([
		['2026-01-01', 'Thu, 1 Jan 2026'],
		['2026-02-01', 'Sun, 1 Feb 2026'],
		['2026-03-01', 'Sun, 1 Mar 2026'],
		['2026-04-01', 'Wed, 1 Apr 2026'],
		['2026-05-01', 'Fri, 1 May 2026'],
		['2026-06-01', 'Mon, 1 Jun 2026'],
		['2026-07-01', 'Wed, 1 Jul 2026'],
		['2026-08-01', 'Sat, 1 Aug 2026'],
		['2026-09-01', 'Tue, 1 Sep 2026'],
		['2026-10-01', 'Thu, 1 Oct 2026'],
		['2026-11-01', 'Sun, 1 Nov 2026'],
		['2026-12-01', 'Tue, 1 Dec 2026'],
		['2026-11-18', 'Wed, 18 Nov 2026'],
		['2024-02-29', 'Thu, 29 Feb 2024'],
		['2026-12-31', 'Thu, 31 Dec 2026'],
	])('formats %s as the UTC date %s', (date, expected) => {
		expect(
			getDayTooltip({ kind: 'day', date, count: 0, level: 0 }, copy).date
		).toBe(expected)
	})

	it.each([
		{ count: 0, expected: 'No contributions' },
		{ count: 1, expected: '1 contribution' },
		{ count: 2, expected: '2 contributions' },
		{ count: 1000, expected: '1,000 contributions' },
		{ count: 1_234_567, expected: '1,234,567 contributions' },
	])('labels $count as $expected', ({ count, expected }) => {
		expect(
			getDayTooltip({ kind: 'day', date: '2026-11-18', count, level: 0 }, copy)
				.count
		).toBe(expected)
	})

	it.each([
		{ count: 2, gitLabCount: 1, expected: 'GitHub 1 · GitLab 1' },
		{ count: 60, gitLabCount: 47, expected: 'GitHub 13 · GitLab 47' },
		{ count: 6912, gitLabCount: 5678, expected: 'GitHub 1,234 · GitLab 5,678' },
	])(
		'shows both sources for $count contributions with $gitLabCount from GitLab',
		({ count, gitLabCount, expected }) => {
			expect(
				getDayTooltip(
					{ kind: 'day', date: '2026-11-18', count, gitLabCount, level: 0 },
					copy
				).split
			).toBe(expected)
		}
	)

	it.each([
		{ count: 0, gitLabCount: undefined },
		{ count: 0, gitLabCount: 0 },
		{ count: 1, gitLabCount: undefined },
		{ count: 453, gitLabCount: 0 },
		{ count: 1, gitLabCount: 1 },
		{ count: 1234, gitLabCount: 1234 },
	])(
		'omits the split for $count contributions with $gitLabCount from GitLab',
		({ count, gitLabCount }) => {
			expect(
				getDayTooltip(
					{ kind: 'day', date: '2026-11-18', count, gitLabCount, level: 0 },
					copy
				).split
			).toBeUndefined()
		}
	)
})
