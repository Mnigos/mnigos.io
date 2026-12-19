import { runOxlintFixture } from '../helpers/oxlint-runner.helper.mts'

const rules = ['spec-beside-source'] as const
const missingSiblingDiagnostic = {
	code: 'mnigos(spec-beside-source)',
	message:
		'post.spec.ts has no sibling post.ts, .mts, .astro or .json source. Name the spec after the file it tests and move it next to that file, or name a test of a rule across files *.convention.spec.ts (AGENTS.md testing).',
} as const

test.each(['.ts', '.mts', '.astro', '.json'])(
	'accepts a sibling %s file',
	extension => {
		expect(
			runOxlintFixture({
				rules,
				filename: 'post.spec.ts',
				sibling: `post${extension}`,
			})
		).toStrictEqual({
			status: 0,
			diagnostics: [],
			code: 'export {}',
		})
	}
)

test.each(['convention', 'integration', 'interaction', 'e2e'])(
	'exempts a %s spec without a sibling',
	kind => {
		expect(
			runOxlintFixture({ rules, filename: `post.${kind}.spec.ts` })
		).toStrictEqual({
			status: 0,
			diagnostics: [],
			code: 'export {}',
		})
	}
)

test.each([undefined, 'other.ts', 'post.tsx', 'post.md'])(
	'reports a missing sibling source when the fixture adds %s',
	sibling => {
		expect(
			runOxlintFixture({ rules, filename: 'post.spec.ts', sibling })
		).toStrictEqual({
			status: 1,
			diagnostics: [missingSiblingDiagnostic],
			code: 'export {}',
		})
	}
)

test('looks for a sibling by the symlink target name and directory', () => {
	expect(
		runOxlintFixture({
			rules,
			filename: 'actual/post.spec.ts',
			sibling: 'actual/post.json',
			link: 'alias.spec.ts',
		})
	).toStrictEqual({ status: 0, diagnostics: [], code: 'export {}' })
})

test('reports the missing real sibling when only the symlink has one beside it', () => {
	expect(
		runOxlintFixture({
			rules,
			filename: 'actual/post.spec.ts',
			sibling: 'alias.ts',
			link: 'alias.spec.ts',
		})
	).toStrictEqual({
		status: 1,
		diagnostics: [missingSiblingDiagnostic],
		code: 'export {}',
	})
})
