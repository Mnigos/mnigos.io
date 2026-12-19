import { existsSync, realpathSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineRule } from '@oxlint/plugins'
import { toFilePath } from '../helpers/file-role.helper.mts'

const SPEC_SUFFIX = '.spec.ts'
const EXEMPT_SPEC_PATTERN =
	/\.(?:convention|integration|interaction|e2e)\.spec\.ts$/u
const SOURCE_EXTENSIONS = ['.ts', '.mts', '.astro', '.json'] as const
const REPO_ROOT = toFilePath(
	realpathSync(fileURLToPath(new URL('../../..', import.meta.url)))
).path

/** The spec's real path relative to the repository root, so a symlinked or worktree checkout gives the same answer. */
function toRepoPath(filename: string) {
	const path = existsSync(filename) ? realpathSync(filename) : filename

	return posix.relative(REPO_ROOT, toFilePath(path).path)
}

/**
 * Requires every `<stem>.spec.ts` to sit next to a `<stem>.ts`, `<stem>.mts`, `<stem>.astro` or `<stem>.json` source,
 * so `post.helper.spec.ts` pairs with `post.helper.ts` and `contributions.snapshot.spec.ts` with
 * `contributions.snapshot.json`. `*.convention`, `*.integration`, `*.interaction` and `*.e2e` specs test a rule
 * across files and are exempt.
 */
export const specBesideSourceRule = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'A spec sits next to the source file it tests and shares its name.',
		},
		messages: {
			missingSource:
				'{{ spec }} has no sibling {{ stem }}.ts, .mts, .astro or .json source. Name the spec after the file it tests and move it next to that file, or name a test of a rule across files *.convention.spec.ts (AGENTS.md testing).',
		},
	},
	create(context) {
		const repoPath = toRepoPath(context.filename)
		const spec = posix.basename(repoPath)

		if (!spec.endsWith(SPEC_SUFFIX) || EXEMPT_SPEC_PATTERN.test(spec)) return {}

		const stem = spec.slice(0, -SPEC_SUFFIX.length)
		const directory = posix.join(REPO_ROOT, posix.dirname(repoPath))

		return {
			Program(node) {
				if (
					!SOURCE_EXTENSIONS.some(extension =>
						existsSync(posix.join(directory, `${stem}${extension}`))
					)
				)
					context.report({
						node,
						messageId: 'missingSource',
						data: { spec, stem },
					})
			},
		}
	},
})
