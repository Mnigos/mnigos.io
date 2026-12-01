import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GitHubContributionsError } from './contributions.client'
import { fetchRepositoryContributions } from './day-details.client'
import type {
	CollectionQuery,
	Connection,
	ContributionNode,
	PageRequest,
	Repository,
} from './day-details.client.types'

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
	it('fetches all years since 2021 and preserves commit day labels while converting all other instants to Warsaw', async () => {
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

	it.each(fields)(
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

	it.each(fields)(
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

	it('fails closed when a later contribution page contains a private repository', async () => {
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

	it.each([99, 100])(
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

	it('skips entries, repositories and nodes GitHub hides as null instead of failing', async () => {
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
