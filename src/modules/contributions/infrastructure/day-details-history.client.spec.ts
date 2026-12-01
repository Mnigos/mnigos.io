import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GitHubContributionsError } from './contributions.client'
import {
	COLLECTION_QUERY,
	fetchCommitHistories,
	fetchRepositoryContributions,
	HISTORY_QUERY,
} from './day-details.client'
import type {
	CollectionQuery,
	Connection,
	ContributionNode,
	HistoryNode,
	Repository,
} from './day-details.client.types'

type Collection = CollectionQuery['viewer']['contributionsCollection']

interface RequestBody {
	query: string
	variables: { from?: string; after?: string; id?: string }
}

const repository: Repository = {
	id: 'R_FIXTURE',
	nameWithOwner: 'fixture/public-project',
	isPrivate: false,
	isFork: false,
}
const token = 'fixture-token'
const privateText = 'fixture/private-project secret title secret body'
const privateFailure =
	'GitHub day details: a private repository is in a public list, nothing was written'
const window = {
	repositoryId: repository.id,
	from: '2026-07-01',
	to: '2026-07-02',
}

function connection<T>(
	nodes: T[],
	cursor: string | null = null
): Connection<T> {
	return {
		nodes,
		pageInfo: { hasNextPage: cursor !== null, endCursor: cursor },
	}
}

function collection(overrides: Partial<Collection> = {}): CollectionQuery {
	return {
		viewer: {
			id: 'VIEWER_FIXTURE',
			contributionsCollection: {
				commitContributionsByRepository: [],
				pullRequestContributionsByRepository: [],
				pullRequestReviewContributionsByRepository: [],
				issueContributionsByRepository: [],
				repositoryContributions: connection<ContributionNode>([]),
				...overrides,
			},
		},
	}
}

function readBody(init: RequestInit | undefined) {
	if (typeof init?.body !== 'string') throw new Error('Expected a JSON body')
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the client under test writes this body
	return JSON.parse(init.body) as RequestBody
}

function historyNode(overrides: Partial<HistoryNode> = {}): HistoryNode {
	return {
		oid: 'a'.repeat(40),
		authoredDate: '2026-07-01T22:30:00Z',
		messageHeadline: 'Fixture headline',
		associatedPullRequests: { nodes: [] },
		...overrides,
	}
}

function historyResponse(
	nodes: (HistoryNode | null)[],
	cursor: string | null = null,
	isPrivate = false
) {
	return {
		data: {
			node: {
				isPrivate,
				defaultBranchRef: { target: { history: connection(nodes, cursor) } },
			},
		},
	}
}

beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(new Date('2026-11-30T12:00:00Z'))
	vi.stubGlobal(
		'fetch',
		vi
			.fn<typeof fetch>()
			.mockRejectedValue(new Error('Unexpected network request'))
	)
	for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const)
		vi.spyOn(console, method).mockImplementation(() => {})
})

afterEach(() => {
	try {
		for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const) {
			expect(inspect(vi.mocked(console[method]).mock.calls)).not.toContain(
				privateText
			)
			expect(inspect(vi.mocked(console[method]).mock.calls)).not.toContain(
				token
			)
		}
	} finally {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		vi.useRealTimers()
	}
})

describe('fetchCommitHistories', () => {
	it('pages history, uses Warsaw author days and drops linked PRs from other or private repositories', async () => {
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json(
					historyResponse(
						[
							historyNode({
								associatedPullRequests: {
									nodes: [
										{
											number: 77,
											repository: { id: 'R_UPSTREAM', isPrivate: false },
										},
										{
											number: 88,
											repository: { id: repository.id, isPrivate: true },
										},
										{
											number: 9,
											repository: { id: repository.id, isPrivate: false },
										},
									],
								},
							}),
							historyNode({
								oid: 'b'.repeat(40),
								associatedPullRequests: {
									nodes: [
										{
											number: 77,
											repository: { id: 'R_UPSTREAM', isPrivate: false },
										},
									],
								},
							}),
						],
						'HISTORY_NEXT'
					)
				)
			)
			.mockResolvedValueOnce(
				Response.json(
					historyResponse([
						historyNode({
							oid: 'c'.repeat(40),
							associatedPullRequests: {
								nodes: [
									{
										number: 88,
										repository: { id: repository.id, isPrivate: true },
									},
								],
							},
						}),
					])
				)
			)
		vi.stubGlobal('fetch', request)
		expect(
			await fetchCommitHistories([window], 'VIEWER_FIXTURE', token)
		).toEqual([
			{
				...window,
				commits: [
					{
						date: '2026-07-02',
						authoredDate: '2026-07-01T22:30:00Z',
						commit: ['a'.repeat(40), 'Fixture headline', 9],
					},
					{
						date: '2026-07-02',
						authoredDate: '2026-07-01T22:30:00Z',
						commit: ['b'.repeat(40), 'Fixture headline'],
					},
					{
						date: '2026-07-02',
						authoredDate: '2026-07-01T22:30:00Z',
						commit: ['c'.repeat(40), 'Fixture headline'],
					},
				],
			},
		])
		expect(request).toHaveBeenCalledTimes(2)
		expect(readBody(request.mock.calls[1]?.[1]).variables).toMatchObject({
			id: repository.id,
			author: 'VIEWER_FIXTURE',
			after: 'HISTORY_NEXT',
		})
	})

	it.each([false, true])(
		'aborts on a private history repository, including later page %s',
		async laterPage => {
			const request = vi.fn<typeof fetch>()
			if (laterPage)
				request.mockResolvedValueOnce(
					Response.json(historyResponse([], 'NEXT'))
				)
			request.mockResolvedValueOnce(
				Response.json(
					historyResponse(
						[historyNode({ messageHeadline: privateText })],
						null,
						true
					)
				)
			)
			vi.stubGlobal('fetch', request)
			const failure = await fetchCommitHistories(
				[window],
				'VIEWER_FIXTURE',
				token
			).catch((error: unknown) => error)
			expect(failure).toBeInstanceOf(GitHubContributionsError)
			expect(failure).toHaveProperty('message', privateFailure)
			expect(inspect(failure, { depth: Infinity })).not.toContain(privateText)
		}
	)

	it('skips history and linked pull request nodes GitHub hides as null', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockResolvedValueOnce(
				Response.json(
					historyResponse([
						null,
						historyNode({
							associatedPullRequests: {
								nodes: [
									null,
									{
										number: 4,
										repository: { id: repository.id, isPrivate: false },
									},
								],
							},
						}),
					])
				)
			)
		)

		const [history] = await fetchCommitHistories(
			[window],
			'VIEWER_FIXTURE',
			token
		)

		expect(history?.commits.map(({ commit }) => commit)).toEqual([
			['a'.repeat(40), 'Fixture headline', 4],
		])
	})

	it('makes no request for no history windows', async () => {
		expect(await fetchCommitHistories([], 'VIEWER_FIXTURE', token)).toEqual([])
		expect(fetch).not.toHaveBeenCalled()
	})
})

describe('day detail failure privacy', () => {
	it.each([false, true])(
		'discards GraphQL messages and request metadata with partial data %s',
		async partial => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>().mockImplementation(async () =>
					Response.json({
						...(partial ? { data: collection() } : {}),
						errors: [
							{
								message: privateText,
								extensions: { query: COLLECTION_QUERY, token },
							},
						],
					})
				)
			)
			const failure = await fetchRepositoryContributions(token).catch(
				(error: unknown) => error
			)
			expect(failure).toHaveProperty(
				'message',
				'GitHub day details 2021: GraphQL error'
			)
			expect(failure).not.toHaveProperty('cause')
			const printed = inspect(failure, { depth: Infinity })
			for (const sensitive of [
				privateText,
				token,
				COLLECTION_QUERY,
				'variables',
				'VIEWER_FIXTURE',
			])
				expect(printed).not.toContain(sensitive)
		}
	)

	it.each([403, 500])(
		'reports only HTTP %i from a failed history request',
		async status => {
			vi.stubGlobal(
				'fetch',
				vi
					.fn<typeof fetch>()
					.mockImplementation(async () => new Response(privateText, { status }))
			)
			const failure = await fetchCommitHistories(
				[window],
				'VIEWER_FIXTURE',
				token
			).catch((error: unknown) => error)
			expect(failure).toHaveProperty(
				'message',
				`GitHub commit history: HTTP ${status}`
			)
			expect(failure).not.toHaveProperty('cause')
			expect(inspect(failure, { depth: Infinity })).not.toContain(privateText)
			expect(inspect(failure, { depth: Infinity })).not.toContain(token)
		}
	)

	it('discards a network failure message and its private metadata', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockRejectedValue(
				Object.assign(new Error(privateText), {
					query: HISTORY_QUERY,
					variables: { token },
				})
			)
		)
		const failure = await fetchCommitHistories(
			[window],
			'VIEWER_FIXTURE',
			token
		).catch((error: unknown) => error)
		expect(failure).toHaveProperty(
			'message',
			'GitHub commit history: request failed'
		)
		expect(failure).not.toHaveProperty('cause')
		expect(inspect(failure, { depth: Infinity })).not.toContain(privateText)
	})
})
