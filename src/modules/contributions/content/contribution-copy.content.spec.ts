import { describe, expect, it } from 'vitest'
import { fillTemplate } from '../domain/day-tooltip.helper'
import { CONTRIBUTION_COPY, DAY_PANEL_COPY } from './contribution-copy.content'

describe('CONTRIBUTION_COPY', () => {
	it('keeps exactly the four approved tooltip strings', () => {
		expect(CONTRIBUTION_COPY).toStrictEqual({
			contributionsOne: '{n} contribution',
			contributionsMany: '{n} contributions',
			noContributions: 'No contributions',
			tooltipSplit: 'GitHub {github} · GitLab {gitlab}',
		})
	})
})

describe('DAY_PANEL_COPY', () => {
	it.each([
		['detailTotal', 'contribution', 'contributions'],
		['pullRequests', 'pull request', 'pull requests'],
		['commits', 'commit', 'commits'],
		['reviews', 'review', 'reviews'],
		['issues', 'issue', 'issues'],
		['repositoriesCreated', 'repository created', 'repositories created'],
	] as const)(
		'keeps the singular and plural forms for %s',
		(key, one, many) => {
			expect(fillTemplate(DAY_PANEL_COPY[`${key}One`], { n: 1 })).toBe(
				`1 ${one}`
			)
			expect(fillTemplate(DAY_PANEL_COPY[`${key}Many`], { n: 1234 })).toBe(
				`1,234 ${many}`
			)
		}
	)

	it.each([
		['pushes', 'push', 'pushes'],
		['mergeRequestsOpened', 'merge request opened', 'merge requests opened'],
		['mergeRequestsMerged', 'merge request merged', 'merge requests merged'],
		['approvals', 'approval', 'approvals'],
		['issuesOpened', 'issue opened', 'issues opened'],
		['issuesClosed', 'issue closed', 'issues closed'],
		['comments', 'comment', 'comments'],
		['other', 'other event', 'other events'],
	] as const)(
		'keeps the singular and plural GitLab forms for %s',
		(key, one, many) => {
			expect(fillTemplate(DAY_PANEL_COPY.gitLabKinds[key].one, { n: 1 })).toBe(
				`1 ${one}`
			)
			expect(fillTemplate(DAY_PANEL_COPY.gitLabKinds[key].many, { n: 2 })).toBe(
				`2 ${many}`
			)
		}
	)

	it('separates counts with a spaced middle dot', () => {
		expect(DAY_PANEL_COPY.countSeparator).toBe(' · ')
	})
})
