import { execFileSync } from 'node:child_process'
import { z } from 'zod'
import { ensureRepositoryLabels } from './github-labels'

export interface SizeLabel {
	name: string
	color: string
	description: string
}

export interface ChangedLines {
	nonTest: number
	test: number
	effective: number
}

export interface SizeLabelChanges {
	add?: string
	remove: string[]
}

const pullRequestSchema = z.object({
	baseSha: z.string(),
	labelNames: z.array(z.string()),
})
type PullRequest = z.infer<typeof pullRequestSchema>
const LABEL_SUFFIX =
	'effective changed lines (test files excluded in mixed PRs).'

/** Ordered from smallest; each label starts at its `min` changed lines. */
export const SIZE_LABELS = [
	{
		min: 0,
		name: 'size:XS',
		color: '0e8a16',
		description: `0-9 ${LABEL_SUFFIX}`,
	},
	{
		min: 10,
		name: 'size:S',
		color: '5ebd3e',
		description: `10-29 ${LABEL_SUFFIX}`,
	},
	{
		min: 30,
		name: 'size:M',
		color: 'fbca04',
		description: `30-99 ${LABEL_SUFFIX}`,
	},
	{
		min: 100,
		name: 'size:L',
		color: 'fe7d37',
		description: `100-499 ${LABEL_SUFFIX}`,
	},
	{
		min: 500,
		name: 'size:XL',
		color: 'd93f0b',
		description: `500-999 ${LABEL_SUFFIX}`,
	},
	{
		min: 1000,
		name: 'size:XXL',
		color: 'b60205',
		description: `1,000+ ${LABEL_SUFFIX}`,
	},
] as const satisfies readonly (SizeLabel & { min: number })[]

/** Generated snapshots never count, so a snapshot refresh alone is `size:XS`. */
export const SNAPSHOT_EXCLUDE_PATHSPECS = [
	':(glob,exclude)**/*.snapshot.json',
] as const
/** Specs count only in a PR that changes nothing else. */
export const SPEC_EXCLUDE_PATHSPECS = [':(glob,exclude)**/*.spec.ts'] as const
const MANAGED_LABELS = new Set<string>(SIZE_LABELS.map(label => label.name))

/** The added plus removed text lines in `git diff --numstat` output; binary files (`-`) count as zero. */
export function sumChangedLines(numstat: string) {
	return numstat
		.split('\n')
		.filter(Boolean)
		.reduce((total, line) => {
			const [additions = '0', deletions = '0'] = line.split('\t')

			return (
				total +
				(additions === '-' ? 0 : Number(additions)) +
				(deletions === '-' ? 0 : Number(deletions))
			)
		}, 0)
}

/** Splits the total into test and non-test lines; a PR of only tests is sized by its tests. */
export function getChangedLines(total: number, nonTest: number): ChangedLines {
	const test = Math.max(0, total - nonTest)

	return { nonTest, test, effective: nonTest === 0 ? test : nonTest }
}

/** The size label for this many effective changed lines. */
export function getSizeLabel(changedLines: number): SizeLabel {
	const label =
		SIZE_LABELS.findLast(({ min }) => changedLines >= min) ?? SIZE_LABELS[0]

	return {
		name: label.name,
		color: label.color,
		description: label.description,
	}
}

/** Adds the wanted size label and removes every other size label; labels outside the size set are never touched. */
export function planSizeLabelChanges(
	currentLabels: readonly string[],
	wanted: string
): SizeLabelChanges {
	return {
		add: currentLabels.includes(wanted) ? undefined : wanted,
		remove: currentLabels.filter(
			name => MANAGED_LABELS.has(name) && name !== wanted
		),
	}
}

function run(command: string, args: readonly string[]) {
	return execFileSync(command, args, { encoding: 'utf-8' })
}

function readPullRequest(repository: string, pullNumber: string): PullRequest {
	return pullRequestSchema.parse(
		JSON.parse(
			run('gh', [
				'api',
				`repos/${repository}/pulls/${pullNumber}`,
				'--jq',
				'{baseSha: .base.sha, labelNames: [.labels[].name]}',
			])
		)
	)
}

function measure(baseSha: string, pullNumber: string) {
	const headRef = `refs/remotes/pr-size/${pullNumber}`

	execFileSync(
		'git',
		[
			'fetch',
			'--no-tags',
			'origin',
			baseSha,
			`+refs/pull/${pullNumber}/head:${headRef}`,
		],
		{ stdio: 'inherit' }
	)

	const diffArgs = [
		'diff',
		'--numstat',
		'--no-ext-diff',
		'--no-textconv',
		'--ignore-all-space',
		'--ignore-blank-lines',
		`${baseSha}...${headRef}`,
	]

	const total = sumChangedLines(
		run('git', [...diffArgs, '--', '.', ...SNAPSHOT_EXCLUDE_PATHSPECS])
	)
	const nonTest = sumChangedLines(
		run('git', [
			...diffArgs,
			'--',
			'.',
			...SNAPSHOT_EXCLUDE_PATHSPECS,
			...SPEC_EXCLUDE_PATHSPECS,
		])
	)

	return getChangedLines(total, nonTest)
}

function labelPullRequest(repository: string, pullNumber: string) {
	const pullRequest = readPullRequest(repository, pullNumber)
	const lines = measure(pullRequest.baseSha, pullNumber)
	const label = getSizeLabel(lines.effective)
	const { add, remove } = planSizeLabelChanges(
		pullRequest.labelNames,
		label.name
	)
	const issuePath = `repos/${repository}/issues/${pullNumber}/labels`

	ensureRepositoryLabels(repository, SIZE_LABELS)

	if (add)
		run('gh', [
			'api',
			issuePath,
			'--method',
			'POST',
			'--raw-field',
			`labels[]=${add}`,
		])

	for (const name of remove)
		run('gh', [
			'api',
			`${issuePath}/${encodeURIComponent(name)}`,
			'--method',
			'DELETE',
		])

	console.info(
		`${lines.nonTest} non-test lines, ${lines.test} test lines, ${lines.effective} effective lines: ${label.name}`
	)
}

if (import.meta.main) {
	const { GITHUB_REPOSITORY, PR_NUMBER } = process.env

	if (!(GITHUB_REPOSITORY && PR_NUMBER))
		throw new Error('GITHUB_REPOSITORY and PR_NUMBER are required')

	labelPullRequest(GITHUB_REPOSITORY, PR_NUMBER)
}
