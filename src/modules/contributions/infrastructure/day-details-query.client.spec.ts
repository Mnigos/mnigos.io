import { describe, expect, it } from 'vitest'
import {
	COLLECTION_QUERY,
	getPageQuery,
	HISTORY_QUERY,
} from './day-details.client'
import type { PageRequest } from './day-details.client.types'
import { VISIBILITY_QUERY } from './repository-visibility.client'

const fields: PageRequest['field'][] = [
	'commitContributionsByRepository',
	'pullRequestContributionsByRepository',
	'pullRequestReviewContributionsByRepository',
	'issueContributionsByRepository',
	'repositoryContributions',
]

function removeArguments(query: string): string {
	const stripped = query.replaceAll(/\([^()]*\)/gu, '')
	return stripped === query ? stripped : removeArguments(stripped)
}

describe('day detail query privacy', () => {
	it.each([
		COLLECTION_QUERY,
		HISTORY_QUERY,
		VISIBILITY_QUERY,
		...fields.map(getPageQuery),
	])('selects only allowlisted fields in query %#', query => {
		const selection = removeArguments(query)
		const forbidden =
			/\b(?:email|author|committer|name|message|messageBody|body|headRefName|headRepository|baseRefName|login|labels)\b/u
		expect(selection).not.toMatch(forbidden)
		const allowed = new Set([
			'query',
			'viewer',
			'id',
			'contributionsCollection',
			...fields,
			'repository',
			'nameWithOwner',
			'isPrivate',
			'isFork',
			'contributions',
			'pageInfo',
			'hasNextPage',
			'endCursor',
			'nodes',
			'occurredAt',
			'commitCount',
			'pullRequest',
			'number',
			'title',
			'node',
			'on',
			'Repository',
			'defaultBranchRef',
			'target',
			'Commit',
			'history',
			'oid',
			'authoredDate',
			'messageHeadline',
			'associatedPullRequests',
		])
		expect(
			(selection.match(/\b[A-Za-z][A-Za-z0-9]*\b/gu) ?? []).filter(
				field => !allowed.has(field)
			)
		).toEqual([])
	})

	it('selects only the id, privacy flag and current name for visibility checks', () => {
		const selection = removeArguments(VISIBILITY_QUERY)
		expect(selection.match(/\b[A-Za-z][A-Za-z0-9]*\b/gu)?.toSorted()).toEqual([
			'Repository',
			'id',
			'isPrivate',
			'nameWithOwner',
			'nodes',
			'on',
			'query',
		])
	})

	it('requests the history repository privacy flag before reading commits', () => {
		const repositoryFields = /\.\.\. on Repository\s*\{([^{}]*)/u.exec(
			HISTORY_QUERY
		)?.[1]
		expect(repositoryFields).toMatch(/\bisPrivate\b/u)
	})
})
