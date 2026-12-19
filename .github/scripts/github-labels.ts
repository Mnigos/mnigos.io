import { execFileSync } from 'node:child_process'

export interface RepositoryLabel {
	name: string
	color: string
	description: string
}

/** Runs `gh api` with the given arguments and returns its standard output. */
export type GhApi = (args: readonly string[]) => string

const GH_MAX_BUFFER = 64 * 1024 * 1024
const ALREADY_EXISTS_PATTERN = /HTTP 422|already_exists/u

/** The default `gh api` runner, with a buffer large enough for paginated label and PR lists. */
export function ghApi(args: readonly string[]) {
	return execFileSync('gh', ['api', ...args], {
		encoding: 'utf-8',
		maxBuffer: GH_MAX_BUFFER,
	})
}

/** The wanted labels whose names the repository lacks, each name once, in the order wanted. */
export function getMissingLabels<TLabel extends RepositoryLabel>(
	wanted: readonly TLabel[],
	existingNames: readonly string[]
) {
	const existing = new Set(existingNames)

	return [
		...new Map(
			wanted
				.filter(({ name }) => !existing.has(name))
				.map(label => [label.name, label])
		).values(),
	]
}

/** Whether a failed `gh api` call is GitHub's 422 answer, which label creation gives when the name is already taken. */
export function isAlreadyExistsError(error: unknown) {
	if (!(error instanceof Error)) return false

	const output = ['stdout', 'stderr'].map(key =>
		key in error ? String(Reflect.get(error, key)) : ''
	)

	return [error.message, ...output].some(text =>
		ALREADY_EXISTS_PATTERN.test(text)
	)
}

/** Creates the label; when a concurrent run created it first, re-reads it by name and fails only if it is still missing. */
export function createLabelIdempotently(
	repository: string,
	label: RepositoryLabel,
	api: GhApi = ghApi
) {
	try {
		api([
			`repos/${repository}/labels`,
			'--method',
			'POST',
			'--raw-field',
			`name=${label.name}`,
			'--raw-field',
			`color=${label.color}`,
			'--raw-field',
			`description=${label.description}`,
		])
	} catch (error) {
		if (!isAlreadyExistsError(error)) throw error

		api([`repos/${repository}/labels/${encodeURIComponent(label.name)}`])
	}
}

/** Creates every wanted label the repository lacks, so a PR can carry it. */
export function ensureRepositoryLabels(
	repository: string,
	labels: readonly RepositoryLabel[],
	api: GhApi = ghApi
) {
	if (labels.length === 0) return

	const existingNames = api([
		`repos/${repository}/labels?per_page=100`,
		'--paginate',
		'--jq',
		'.[].name',
	])
		.split('\n')
		.filter(Boolean)

	for (const label of getMissingLabels(labels, existingNames))
		createLabelIdempotently(repository, label, api)
}
