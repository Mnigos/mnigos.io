import { inspect } from 'node:util'
import { GitHubContributionsError } from './contributions.client'
import {
	fetchRepositoryContributions,
	COLLECTION_QUERY,
	fetchCommitHistories,
	HISTORY_QUERY,
	getPageQuery,
} from './day-details.client'
import type {
	CollectionQuery,
	Connection,
	ContributionNode,
	PageRequest,
	Repository,
	HistoryNode,
} from './day-details.client.types'
import { VISIBILITY_QUERY } from './repository-visibility.client'

interface RequestBody {
	query: string
	variables: { from?: string; after?: string; id?: string }
}

type Field = PageRequest['field']

type Collection = CollectionQuery['viewer']['contributionsCollection']

const fields: Field[] = [
	'commitContributionsByRepository',
	'pullRequestContributionsByRepository',
	'pullRequestReviewContributionsByRepository',
	'issueContributionsByRepository',
	'repositoryContributions',
]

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

function stubCollections(respond: (body: RequestBody) => CollectionQuery) {
	const request = vi
		.fn<typeof fetch>()
		.mockImplementation(async (_url, init) =>
			Response.json({ data: respond(readBody(init)) })
		)
	vi.stubGlobal('fetch', request)
	return request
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

describe('fetchRepositoryContributions', () => {
	test('fetches all years since 2021 and preserves commit day labels while converting all other instants to Warsaw', async () => {
		const occurredAt = '2026-07-01T22:30:00Z'
		const request = stubCollections(({ variables }) =>
			variables.from?.startsWith('2026')
				? collection({
						commitContributionsByRepository: [
							{
								repository,
								contributions: connection([{ occurredAt, commitCount: 7 }]),
							},
						],
						pullRequestContributionsByRepository: [
							{
								repository,
								contributions: connection([
									{
										occurredAt,
										pullRequest: { number: 9, title: 'Fixture pull' },
									},
								]),
							},
						],
						pullRequestReviewContributionsByRepository: [
							{ repository, contributions: connection([{ occurredAt }]) },
						],
						issueContributionsByRepository: [
							{ repository, contributions: connection([{ occurredAt }]) },
						],
						repositoryContributions: connection([{ occurredAt, repository }]),
					})
				: collection()
		)
		const result = await fetchRepositoryContributions(token)
		expect(result).toEqual({
			viewerId: 'VIEWER_FIXTURE',
			repositories: [
				{
					id: repository.id,
					nameWithOwner: repository.nameWithOwner,
					isFork: false,
				},
			],
			truncated: false,
			contributions: [
				{
					repositoryId: repository.id,
					date: '2026-07-01',
					column: 'commits',
					count: 7,
				},
				{
					repositoryId: repository.id,
					date: '2026-07-02',
					column: 'pullRequests',
					count: 1,
					pullRequest: [9, 'Fixture pull'],
				},
				{
					repositoryId: repository.id,
					date: '2026-07-02',
					column: 'reviews',
					count: 1,
				},
				{
					repositoryId: repository.id,
					date: '2026-07-02',
					column: 'issues',
					count: 1,
				},
				{
					repositoryId: repository.id,
					date: '2026-07-02',
					column: 'repositories',
					count: 1,
				},
			],
		})
		expect(
			request.mock.calls.map(([, init]) => readBody(init).variables.from)
		).toEqual(
			[2021, 2022, 2023, 2024, 2025, 2026].map(
				year => `${year}-01-01T00:00:00Z`
			)
		)
	})

	test.each(fields)(
		'paginates %s and selects the requested repository by id',
		async field => {
			const node: ContributionNode = {
				occurredAt: '2026-01-01T08:00:00Z',
				commitCount: 3,
				repository,
			}
			const request = stubCollections(({ variables }) => {
				if (!variables.from?.startsWith('2026')) return collection()
				const entries = connection(
					[node],
					variables.after ? null : 'CURSOR_FIXTURE'
				)
				return collection(
					field === 'repositoryContributions'
						? { repositoryContributions: entries }
						: {
								[field]: [
									...(variables.after
										? [
												{
													repository: { ...repository, id: 'R_UNRELATED' },
													contributions: connection([
														{ ...node, commitCount: 999 },
													]),
												},
											]
										: []),
									{ repository, contributions: entries },
								],
							}
				)
			})
			const result = await fetchRepositoryContributions(token)
			expect(result.contributions).toHaveLength(2)
			expect(
				result.contributions.every(item => item.repositoryId === repository.id)
			).toBe(true)
			expect(result.contributions.map(item => item.count)).toEqual(
				field === 'commitContributionsByRepository' ? [3, 3] : [1, 1]
			)
			expect(
				request.mock.calls.filter(
					([, init]) => readBody(init).variables.after === 'CURSOR_FIXTURE'
				)
			).toHaveLength(1)
		}
	)

	test.each(fields)(
		'fails closed without exposing the private name in %s',
		async field => {
			const privateRepository = {
				...repository,
				isPrivate: true,
				nameWithOwner: privateText,
			}
			stubCollections(() =>
				collection(
					field === 'repositoryContributions'
						? {
								repositoryContributions: connection([
									{
										occurredAt: '2026-01-01T00:00:00Z',
										repository: privateRepository,
									},
								]),
							}
						: {
								[field]: [
									{
										repository: privateRepository,
										contributions: connection([]),
									},
								],
							}
				)
			)
			const failure = await fetchRepositoryContributions(token).catch(
				(error: unknown) => error
			)
			expect(failure).toBeInstanceOf(GitHubContributionsError)
			expect(failure).toHaveProperty('message', privateFailure)
			expect(inspect(failure, { depth: Infinity })).not.toContain(privateText)
		}
	)

	test('fails closed when a later contribution page contains a private repository', async () => {
		stubCollections(({ variables }) =>
			collection({
				issueContributionsByRepository: [
					{
						repository: variables.after
							? { ...repository, isPrivate: true, nameWithOwner: privateText }
							: repository,
						contributions: connection([], variables.after ? null : 'NEXT'),
					},
				],
			})
		)
		await expect(fetchRepositoryContributions(token)).rejects.toThrow(
			privateFailure
		)
	})

	test.each([99, 100])(
		'marks a list of %i repositories as possibly truncated only at the API limit',
		async count => {
			stubCollections(({ variables }) =>
				variables.from?.startsWith('2026')
					? collection({
							commitContributionsByRepository: Array.from(
								{ length: count },
								(_, index) => ({
									repository: { ...repository, id: `R_${index}` },
									contributions: connection([]),
								})
							),
						})
					: collection()
			)
			const result = await fetchRepositoryContributions(token)
			expect(result.truncated).toBe(count === 100)
		}
	)

	test('skips entries, repositories and nodes GitHub hides as null instead of failing', async () => {
		const occurredAt = '2026-07-01T07:00:00Z'
		stubCollections(({ variables }) =>
			variables.from?.startsWith('2026')
				? collection({
						commitContributionsByRepository: [
							null,
							{ repository: null, contributions: connection([{ occurredAt }]) },
							{
								repository,
								contributions: connection([
									null,
									{ occurredAt, commitCount: 2 },
								]),
							},
						],
						repositoryContributions: connection([null]),
					})
				: collection()
		)

		const result = await fetchRepositoryContributions(token)

		expect(result.repositories).toEqual([
			{
				id: repository.id,
				nameWithOwner: repository.nameWithOwner,
				isFork: false,
			},
		])
		expect(result.contributions).toEqual([
			{
				repositoryId: repository.id,
				date: '2026-07-01',
				column: 'commits',
				count: 2,
			},
		])
		expect(result.truncated).toBe(false)
	})
})

const window = {
	repositoryId: repository.id,
	from: '2026-07-01',
	to: '2026-07-02',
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

describe('fetchCommitHistories', () => {
	test('pages history, uses Warsaw author days and drops linked PRs from other or private repositories', async () => {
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

	test.each([false, true])(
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

	test('skips history and linked pull request nodes GitHub hides as null', async () => {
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

	test('makes no request for no history windows', async () => {
		expect(await fetchCommitHistories([], 'VIEWER_FIXTURE', token)).toEqual([])
		expect(fetch).not.toHaveBeenCalled()
	})
})

describe('day detail failure privacy', () => {
	test.each([false, true])(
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

	test.each([403, 500])(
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

	test('discards a network failure message and its private metadata', async () => {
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

function removeArguments(query: string): string {
	const stripped = query.replaceAll(/\([^()]*\)/gu, '')
	return stripped === query ? stripped : removeArguments(stripped)
}

describe('day detail query privacy', () => {
	test.each([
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

	test('selects only the id, privacy flag and current name for visibility checks', () => {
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

	test('requests the history repository privacy flag before reading commits', () => {
		const repositoryFields = /\.\.\. on Repository\s*\{([^{}]*)/u.exec(
			HISTORY_QUERY
		)?.[1]
		expect(repositoryFields).toMatch(/\bisPrivate\b/u)
	})
})
