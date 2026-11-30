import type {
	HistoryWindow,
	PublicRepository,
} from '../domain/contribution.types'

interface PageInfo {
	hasNextPage: boolean
	endCursor: string | null
}

export interface Connection<TNode> {
	pageInfo: PageInfo
	nodes: TNode[]
}

export interface Repository extends PublicRepository {
	isPrivate: boolean
}

export interface ContributionNode {
	occurredAt: string
	commitCount?: number
	pullRequest?: { number: number; title: string }
	repository?: Repository
}

interface RepositoryContributions {
	repository: Repository
	contributions: Connection<ContributionNode>
}

type ContributionField =
	| 'commitContributionsByRepository'
	| 'pullRequestContributionsByRepository'
	| 'pullRequestReviewContributionsByRepository'
	| 'issueContributionsByRepository'

type ContributionsCollection = Record<
	ContributionField,
	RepositoryContributions[]
> & { repositoryContributions: Connection<ContributionNode> }

export interface CollectionQuery {
	viewer: { id: string; contributionsCollection: ContributionsCollection }
}

export interface HistoryNode {
	oid: string
	authoredDate: string
	messageHeadline: string
	associatedPullRequests: {
		nodes: { number: number; repository: { id: string; isPrivate: boolean } }[]
	}
}

export interface HistoryQuery {
	node: {
		isPrivate: boolean
		defaultBranchRef: {
			target: { history?: Connection<HistoryNode> } | null
		} | null
	} | null
}

export interface YearRange {
	year: number
	from: string
	to: string
}

export interface PageRequest extends YearRange {
	field: ContributionField | 'repositoryContributions'
	cursor: string
}

export interface HistoryRequest extends HistoryWindow {
	viewerId: string
	cursor?: string
}
