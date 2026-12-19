import { runOxlintFixture } from '../helpers/oxlint-runner.helper.mts'

const rules = ['test-hook-spacing'] as const
const filename = 'setup.spec.ts'
const before = 'const fixture = []'
const after = 'test("uses the fixture", () => {})'
const hookDiagnostic = {
	code: 'mnigos(test-hook-spacing)',
	message:
		'Separate lifecycle hooks from sibling statements with a blank line (AGENTS.md testing).',
} as const

test.each(['beforeEach', 'afterEach', 'beforeAll', 'afterAll'])(
	'reports and fixes spacing on each side of %s',
	hook => {
		const lines = [before, `${hook}(() => {})`, after]
		const code = lines.join('\n')

		expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
			status: 1,
			diagnostics: [hookDiagnostic, hookDiagnostic],
			code,
		})
		expect(
			runOxlintFixture({ filename, rules, code, fix: true })
		).toStrictEqual({
			status: 0,
			diagnostics: [],
			code: lines.join('\n\n'),
		})
	}
)

test('keeps a hook comment attached and fixes adjacent hooks within a block', () => {
	const code = [
		'describe("fixture", () => {',
		'  const fixture = []',
		'  // Share the fixture across these tests.',
		'  beforeAll(() => {})',
		'  afterAll(() => {})',
		'})',
	].join('\n')

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [hookDiagnostic, hookDiagnostic],
		code,
	})
	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code: [
			'describe("fixture", () => {',
			'  const fixture = []',
			'',
			'  // Share the fixture across these tests.',
			'  beforeAll(() => {})',
			'',
			'  afterAll(() => {})',
			'})',
		].join('\n'),
	})
})

test('accepts an already separated hook and sibling statements', () => {
	const code = [before, 'beforeEach(() => {})', after].join('\n\n')

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code,
	})
})

test('preserves CRLF and indentation when adding blank lines around a nested hook', () => {
	const opening = 'describe("fixture", () => {'
	const preceding = `\t${before}`
	const hook = '\tbeforeEach(() => {})'
	const following = `\t${after}`
	const code = [opening, preceding, hook, following, '})', ''].join('\r\n')

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [hookDiagnostic, hookDiagnostic],
		code,
	})
	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code: [opening, preceding, '', hook, '', following, '})', ''].join('\r\n'),
	})
})

test('reports a hook with a same-line sibling without rewriting the source', () => {
	const code = "beforeEach(() => {}); test('a', () => {})"

	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 1,
		diagnostics: [hookDiagnostic],
		code,
	})
})
