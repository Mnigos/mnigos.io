import { runOxlintFixture } from '../helpers/oxlint-runner.helper.mts'

const rules = ['inferred-type-placement'] as const
const filename = 'post.schema.ts'
const schema = "import { z } from 'zod'\n\nexport const post = z.string()"
const postAlias = 'export type Post = z.infer<typeof post>'
const postInputAlias = 'export type PostInput = z.input<typeof post>'
const postOutputAlias = 'export type PostOutput = z.output<typeof post>'
const aliases = [postAlias, postInputAlias, postOutputAlias] as const

function blankLineDiagnostic(name: string, schemaName: string) {
	return {
		code: 'mnigos(inferred-type-placement)',
		message: `Remove the blank line above type ${name}; it stays attached to ${schemaName}, the schema it is inferred from (AGENTS.md code rules).`,
	}
}

test('allows infer, input and output immediately beneath a shared schema', () => {
	const code = [schema, ...aliases].join('\n')

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code,
	})
})

test.each([
	['Post', postAlias],
	['PostInput', postInputAlias],
	['PostOutput', postOutputAlias],
])('reports a misplaced %s without moving code', (name, alias) => {
	const code = [schema, 'const fallback = "draft"', alias].join('\n')

	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(inferred-type-placement)',
				message: `Declare type ${name} directly under post, the schema it is inferred from (AGENTS.md code rules).`,
			},
		],
		code,
	})
})

test('fixes both blank lines around an intervening comment and preserves the comment', () => {
	const comment = '/** The parsed post. */'
	const code = [schema, comment, postAlias].join('\n\n')

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [blankLineDiagnostic('Post', 'post')],
		code,
	})
	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code: [schema, comment, postAlias].join('\n'),
	})
})

test('fixes every alias gap and another schema gap in one invocation', () => {
	const other = 'const tag = z.string()'
	const tagType = 'type Tag = z.infer<typeof tag>'
	const code = [
		[schema, ...aliases].join('\n\n'),
		[other, tagType].join('\n\n'),
	].join('\n\n')

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [
			blankLineDiagnostic('Post', 'post'),
			blankLineDiagnostic('PostInput', 'post'),
			blankLineDiagnostic('PostOutput', 'post'),
			blankLineDiagnostic('Tag', 'tag'),
		],
		code,
	})
	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code: [[schema, ...aliases].join('\n'), [other, tagType].join('\n')].join(
			'\n\n'
		),
	})
})

test('preserves CRLF and indentation when removing blank lines around an alias comment', () => {
	const prefix = schema.replaceAll('\n', '\r\n')
	const comment = '\t/** The parsed post. */'
	const alias = `  ${postAlias}`
	const code = `${prefix}\r\n  \r\n${comment}\r\n\t\r\n${alias}\r\n`

	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [blankLineDiagnostic('Post', 'post')],
		code,
	})
	expect(runOxlintFixture({ filename, rules, code, fix: true })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code: [prefix, comment, alias, ''].join('\r\n'),
	})
})
