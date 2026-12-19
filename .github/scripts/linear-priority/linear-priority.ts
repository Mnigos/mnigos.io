import { readFileSync } from 'node:fs'
import { ensureRepositoryLabels, ghApi } from '../github-labels'
import {
	getTicketNumber,
	isSameRepositoryPull,
	LINEAR_TEAM_KEY,
	planLabelChanges,
	REPOSITORY,
} from './linear-priority.policy'
import {
	type OpenPull,
	pullPagesSchema,
	pullRequestEventSchema,
	ticketPrioritiesSchema,
} from './linear-priority.schemas'

export interface SyncEnvironment {
	GITHUB_REPOSITORY?: string
	LINEAR_API_KEY?: string
}

const LINEAR_API_URL = 'https://api.linear.app/graphql'
const ISSUES_QUERY = `query TicketPriorities($team: String!, $numbers: [Float!]!) {
	issues(first: 250, filter: { team: { key: { eq: $team } }, number: { in: $numbers } }) {
		nodes { number priority }
	}
}`
export const MISSING_KEY_NOTICE =
	'LINEAR_API_KEY is not set, so priority labels were not synced. Add the repository secret to turn the sync on.'

/** Every page of a list endpoint, read through `gh api --paginate --slurp`. */
function readAllPages(path: string) {
	const text = ghApi([`${path}?per_page=100`, '--paginate', '--slurp'])

	return JSON.parse(text) as unknown
}

/** The PR of a `pull_request_target` event, or every open PR for the hourly and manual runs. */
function readPulls(repository: string): OpenPull[] {
	const { GITHUB_EVENT_NAME, GITHUB_EVENT_PATH } = process.env

	if (GITHUB_EVENT_NAME === 'pull_request_target' && GITHUB_EVENT_PATH) {
		const event = pullRequestEventSchema.parse(
			JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf-8'))
		)

		return [event.pull_request]
	}

	return pullPagesSchema.parse(readAllPages(`repos/${repository}/pulls`)).flat()
}

/** The Linear priority of each MNG ticket number; tickets Linear does not know are left out. */
async function fetchPriorities(apiKey: string, numbers: readonly number[]) {
	const response = await fetch(LINEAR_API_URL, {
		method: 'POST',
		headers: { Authorization: apiKey, 'Content-Type': 'application/json' },
		body: JSON.stringify({
			query: ISSUES_QUERY,
			variables: { team: LINEAR_TEAM_KEY, numbers },
		}),
	})
	const body = ticketPrioritiesSchema.parse(await response.json())

	if (!response.ok || body.errors || !body.data)
		throw new Error(
			`Linear API ${response.status}: ${body.errors?.map(error => error.message).join('; ') ?? 'no data'}`
		)

	return new Map(
		body.data.issues.nodes.map(issue => [issue.number, issue.priority])
	)
}

async function syncPriorityLabels(repository: string, apiKey: string) {
	const pulls = readPulls(repository)
	const tickets = pulls.flatMap(pull => {
		if (!isSameRepositoryPull(pull.head)) return []

		const ticket = getTicketNumber(pull.head.ref)

		return ticket === undefined ? [] : [{ pull, ticket }]
	})

	if (tickets.length === 0) {
		console.info('No PR on an MNG branch of this repository.')
		return
	}

	const priorities = await fetchPriorities(
		apiKey,
		tickets.map(({ ticket }) => ticket)
	)
	const plans = tickets.flatMap(({ pull, ticket }) => {
		const priority = priorities.get(ticket)

		if (priority === undefined) {
			console.info(`#${pull.number}: MNG-${ticket} not found in Linear.`)
			return []
		}

		const labels = pull.labels.map(label => label.name)

		return [{ pull, ticket, ...planLabelChanges(labels, priority) }]
	})

	ensureRepositoryLabels(
		repository,
		plans.flatMap(plan => (plan.add ? [plan.add] : []))
	)

	for (const { pull, ticket, add, remove } of plans) {
		const issuePath = `repos/${repository}/issues/${pull.number}/labels`

		for (const name of remove)
			ghApi([`${issuePath}/${encodeURIComponent(name)}`, '--method', 'DELETE'])

		if (add)
			ghApi([
				issuePath,
				'--method',
				'POST',
				'--raw-field',
				`labels[]=${add.name}`,
			])

		if (add || remove.length > 0)
			console.info(
				`#${pull.number} MNG-${ticket}: +${add?.name ?? 'none'} -${remove.join(', ') || 'none'}`
			)
	}
}

/** Syncs the labels of this repository's PRs; without a Linear key it prints a notice and changes nothing, so the run stays green. */
export async function runSync({
	GITHUB_REPOSITORY,
	LINEAR_API_KEY,
}: SyncEnvironment) {
	if (GITHUB_REPOSITORY?.toLowerCase() !== REPOSITORY)
		throw new Error(`Unsupported repository ${GITHUB_REPOSITORY}`)

	if (!LINEAR_API_KEY) {
		console.info(`::notice::${MISSING_KEY_NOTICE}`)
		return
	}

	await syncPriorityLabels(GITHUB_REPOSITORY, LINEAR_API_KEY)
}

if (import.meta.main) await runSync(process.env)
