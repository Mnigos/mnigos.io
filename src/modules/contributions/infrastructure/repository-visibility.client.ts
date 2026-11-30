import { GitHubContributionsError, requestGitHub } from './contributions.client'
import { createRequest } from './day-details.client'
import type { Repository } from './day-details.client.types'

/** A node that is not a repository answers the fragment with no fields. */
interface VisibilityQuery {
	nodes: (Partial<
		Pick<Repository, 'id' | 'nameWithOwner' | 'isPrivate'>
	> | null)[]
}

const MAX_NODE_IDS = 100
export const VISIBILITY_QUERY = `query ($ids: [ID!]!) {
	nodes(ids: $ids) {
		... on Repository { id isPrivate nameWithOwner }
	}
}`

/** Current `owner/name` by node id of the given repositories that are still public; deleted, hidden and private ones are left out. */
export async function fetchPublicRepositoryNames(
	ids: readonly string[],
	token: string
) {
	const request = createRequest(token)
	const batches = Array.from(
		{ length: Math.ceil(ids.length / MAX_NODE_IDS) },
		(_, index) => ids.slice(index * MAX_NODE_IDS, (index + 1) * MAX_NODE_IDS)
	)
	const responses = await Promise.all(
		batches.map(async batch => {
			const { nodes } = await requestGitHub<VisibilityQuery>(
				request,
				'GitHub repository check',
				VISIBILITY_QUERY,
				{ ids: batch }
			)

			// A short or reordered answer would read as deleted repositories and remove public history.
			if (
				nodes.length !== batch.length ||
				nodes.some(
					(node, index) => node?.id !== undefined && node.id !== batch[index]
				)
			)
				throw new GitHubContributionsError(
					'GitHub repository check: the answer did not match the ids asked for'
				)
			return nodes
		})
	)

	return Object.fromEntries(
		responses.flatMap(nodes =>
			nodes.flatMap(node =>
				node?.id && node.nameWithOwner && node.isPrivate === false
					? [[node.id, node.nameWithOwner] as const]
					: []
			)
		)
	)
}
