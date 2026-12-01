import { graphql } from '@octokit/graphql'
import type {
	CountColumn,
	DatedCommit,
	FetchedHistory,
	HistoryWindow,
	RepositoryContribution,
} from '../domain/contribution.types'
import type { DayCommit } from '../domain/day-detail.schemas'
import { addDays, getWarsawDate } from '../domain/iso-date.helper'
import {
	GitHubContributionsError,
	getContributionYearRange,
	requestGitHub,
} from './contributions.client'
import type {
	CollectionQuery,
	Connection,
	ContributionNode,
	HistoryNode,
	HistoryQuery,
	HistoryRequest,
	PageRequest,
	Repository,
	RepositoryContributions,
	YearRange,
} from './day-details.client.types'

const MAX_REPOSITORIES = 100
const BY_REPOSITORY = [
	{
		column: 'commits',
		field: 'commitContributionsByRepository',
		node: 'occurredAt commitCount',
	},
	{
		column: 'pullRequests',
		field: 'pullRequestContributionsByRepository',
		node: 'occurredAt pullRequest { number title }',
	},
	{
		column: 'reviews',
		field: 'pullRequestReviewContributionsByRepository',
		node: 'occurredAt',
	},
	{
		column: 'issues',
		field: 'issueContributionsByRepository',
		node: 'occurredAt',
	},
] as const satisfies readonly {
	column: CountColumn
	field: PageRequest['field']
	node: string
}[]
const REPOSITORY = 'repository { id nameWithOwner isPrivate isFork }'
const PAGE = 'pageInfo { hasNextPage endCursor }'
const CREATED_NODE = `occurredAt ${REPOSITORY}`

function getFieldSelection(field: PageRequest['field'], after: string): string {
	if (field === 'repositoryContributions')
		return `repositoryContributions(first: 100${after}) { ${PAGE} nodes { ${CREATED_NODE} } }`

	const { node } = BY_REPOSITORY.find(kind => kind.field === field) ?? {}

	return `${field}(maxRepositories: ${MAX_REPOSITORIES}) { ${REPOSITORY} contributions(first: 100${after}) { ${PAGE} nodes { ${node} } } }`
}

export const COLLECTION_QUERY = `query ($from: DateTime!, $to: DateTime!) {
	viewer {
		id
		contributionsCollection(from: $from, to: $to) {
			${[...BY_REPOSITORY.map(({ field }) => field), 'repositoryContributions' as const].map(field => getFieldSelection(field, '')).join('\n\t\t\t')}
		}
	}
}`

/** The next page of one list; `after` applies to every repository in a by-repository list, so callers pick theirs by id. */
export function getPageQuery(field: PageRequest['field']) {
	return `query ($from: DateTime!, $to: DateTime!, $after: String!) {
	viewer {
		id
		contributionsCollection(from: $from, to: $to) {
			${getFieldSelection(field, ', after: $after')}
		}
	}
}`
}

/** Commits by the viewer on the default branch, with only the fields the day detail shows. Pages stay small because looking up linked pull requests in a large repository runs into GitHub's 10 second limit. */
export const HISTORY_QUERY = `query ($id: ID!, $author: ID!, $since: GitTimestamp!, $until: GitTimestamp!, $after: String) {
	node(id: $id) {
		... on Repository {
			isPrivate
			defaultBranchRef {
				target {
					... on Commit {
						history(author: { id: $author }, since: $since, until: $until, first: 25, after: $after) {
							${PAGE}
							nodes {
								oid
								authoredDate
								messageHeadline
								associatedPullRequests(first: 5) { nodes { number repository { id isPrivate } } }
							}
						}
					}
				}
			}
		}
	}
}`

function getVisibleEntries(
	entries: readonly (RepositoryContributions | null)[]
) {
	return entries.flatMap(entry =>
		entry?.repository
			? [{ repository: entry.repository, contributions: entry.contributions }]
			: []
	)
}

function getVisibleNodes(nodes: readonly (ContributionNode | null)[]) {
	return nodes.filter(node => node !== null)
}

function assertPublic(repositories: readonly Pick<Repository, 'isPrivate'>[]) {
	if (repositories.some(({ isPrivate }) => isPrivate))
		throw new GitHubContributionsError(
			'GitHub day details: a private repository is in a public list, nothing was written'
		)
}

async function fetchRemainingNodes(
	page: PageRequest,
	repositoryId: string | undefined,
	request: typeof graphql
): Promise<ContributionNode[]> {
	const { from, to, field, cursor, year } = page
	const data = await requestGitHub<CollectionQuery>(
		request,
		`GitHub day details ${year}`,
		getPageQuery(field),
		{ from, to, after: cursor }
	)
	const collection = data.viewer.contributionsCollection
	const entries =
		field === 'repositoryContributions'
			? []
			: getVisibleEntries(collection[field])

	assertPublic(entries.map(({ repository }) => repository))

	const connection =
		field === 'repositoryContributions'
			? collection.repositoryContributions
			: entries.find(({ repository }) => repository.id === repositoryId)
					?.contributions

	if (!connection)
		throw new GitHubContributionsError(
			`GitHub day details ${year}: a page is missing`
		)

	const { hasNextPage, endCursor } = connection.pageInfo

	return hasNextPage && endCursor
		? [
				...getVisibleNodes(connection.nodes),
				...(await fetchRemainingNodes(
					{ ...page, cursor: endCursor },
					repositoryId,
					request
				)),
			]
		: getVisibleNodes(connection.nodes)
}

async function getAllNodes(
	range: YearRange,
	field: PageRequest['field'],
	{ pageInfo, nodes }: Connection<ContributionNode | null>,
	repositoryId: string | undefined,
	request: typeof graphql
) {
	return pageInfo.hasNextPage && pageInfo.endCursor
		? [
				...getVisibleNodes(nodes),
				...(await fetchRemainingNodes(
					{ ...range, field, cursor: pageInfo.endCursor },
					repositoryId,
					request
				)),
			]
		: getVisibleNodes(nodes)
}

/** Commit contributions sit at midnight Pacific of their calendar day, so their UTC date is the calendar day; every other kind is an instant. */
function getContributionDate(column: CountColumn, occurredAt: string) {
	return column === 'commits'
		? occurredAt.slice(0, 10)
		: getWarsawDate(occurredAt)
}

async function fetchYear(year: number, request: typeof graphql) {
	const range = {
		year,
		from: `${year}-01-01T00:00:00Z`,
		to: `${year}-12-31T23:59:59Z`,
	}
	const { viewer } = await requestGitHub<CollectionQuery>(
		request,
		`GitHub day details ${year}`,
		COLLECTION_QUERY,
		range
	)
	const collection = viewer.contributionsCollection
	const lists = BY_REPOSITORY.map(({ column, field }) => ({
		column,
		field,
		entries: getVisibleEntries(collection[field]),
		listed: collection[field].length,
	}))
	const repositories = lists.flatMap(({ entries }) =>
		entries.map(({ repository }) => repository)
	)

	assertPublic(repositories)

	const byRepository = await Promise.all(
		lists.flatMap(({ column, field, entries }) =>
			entries.map(async ({ repository, contributions }) => {
				const nodes = await getAllNodes(
					range,
					field,
					contributions,
					repository.id,
					request
				)

				return nodes.map(
					({
						occurredAt,
						commitCount,
						pullRequest,
					}): RepositoryContribution => ({
						repositoryId: repository.id,
						date: getContributionDate(column, occurredAt),
						column,
						count: column === 'commits' ? (commitCount ?? 0) : 1,
						...(pullRequest && {
							pullRequest: [pullRequest.number, pullRequest.title],
						}),
					})
				)
			})
		)
	)
	const created = await getAllNodes(
		range,
		'repositoryContributions',
		collection.repositoryContributions,
		undefined,
		request
	)
	const createdRepositories = created.flatMap(({ repository }) =>
		repository ? [repository] : []
	)

	assertPublic(createdRepositories)

	return {
		viewerId: viewer.id,
		repositories: [...repositories, ...createdRepositories],
		contributions: [
			...byRepository.flat(),
			...created.flatMap(({ occurredAt, repository }) =>
				repository
					? [
							{
								repositoryId: repository.id,
								date: getWarsawDate(occurredAt),
								column: 'repositories' as const,
								count: 1,
							},
						]
					: []
			),
		],
		truncated: lists.some(({ listed }) => listed >= MAX_REPOSITORIES),
	}
}

export function createRequest(token: string) {
	return graphql.defaults({ headers: { authorization: `bearer ${token}` } })
}

export async function fetchRepositoryContributions(token: string) {
	const request = createRequest(token)
	const years = await Promise.all(
		getContributionYearRange().map(async year => await fetchYear(year, request))
	)
	const repositories = new Map(
		years.flatMap(({ repositories: list }) =>
			list.map(({ id, nameWithOwner, isFork }) => [
				id,
				{ id, nameWithOwner, isFork },
			])
		)
	)

	return {
		viewerId: years[0]?.viewerId ?? '',
		repositories: [...repositories.values()],
		contributions: years.flatMap(({ contributions }) => contributions),
		truncated: years.some(({ truncated }) => truncated),
	}
}

/** Keeps a linked pull request only from the queried repository and only while it is public, so forks never show upstream numbers. */
function toDatedCommit(
	repositoryId: string,
	{ oid, authoredDate, messageHeadline, associatedPullRequests }: HistoryNode
): DatedCommit {
	const pullRequest = associatedPullRequests.nodes.find(
		node =>
			node !== null &&
			node.repository.id === repositoryId &&
			!node.repository.isPrivate
	)
	const commit: DayCommit = pullRequest
		? [oid, messageHeadline, pullRequest.number]
		: [oid, messageHeadline]

	return { date: getWarsawDate(authoredDate), authoredDate, commit }
}

/** `until` reaches a week past the window because GitHub filters on the commit date, which a rebase moves past the author date. */
async function fetchHistoryPages(
	window: HistoryRequest,
	request: typeof graphql
): Promise<HistoryNode[]> {
	const { repositoryId, from, to, viewerId, cursor } = window
	const data = await requestGitHub<HistoryQuery>(
		request,
		'GitHub commit history',
		HISTORY_QUERY,
		{
			id: repositoryId,
			author: viewerId,
			since: `${addDays(from, -1)}T00:00:00Z`,
			until: `${addDays(to, 8)}T00:00:00Z`,
			after: cursor,
		}
	)
	if (data.node) assertPublic([data.node])

	const history = data.node?.defaultBranchRef?.target?.history

	if (!history) return []

	const { hasNextPage, endCursor } = history.pageInfo

	return hasNextPage && endCursor
		? [
				...history.nodes.filter(node => node !== null),
				...(await fetchHistoryPages({ ...window, cursor: endCursor }, request)),
			]
		: history.nodes.filter(node => node !== null)
}

/** One window at a time keeps clear of GitHub's secondary rate limits. */
async function fetchHistories(
	[window, ...rest]: readonly HistoryWindow[],
	viewerId: string,
	request: typeof graphql
): Promise<FetchedHistory[]> {
	if (!window) return []

	const nodes = await fetchHistoryPages({ ...window, viewerId }, request)

	return [
		{
			...window,
			commits: nodes.map(node => toDatedCommit(window.repositoryId, node)),
		},
		...(await fetchHistories(rest, viewerId, request)),
	]
}

export async function fetchCommitHistories(
	windows: readonly HistoryWindow[],
	viewerId: string,
	token: string
) {
	return await fetchHistories(windows, viewerId, createRequest(token))
}
