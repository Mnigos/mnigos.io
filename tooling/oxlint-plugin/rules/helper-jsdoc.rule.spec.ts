import { runOxlintFixture } from '../helpers/oxlint-runner.helper.mts'

const rules = ['helper-jsdoc'] as const
const helper = 'sample.helper.ts'

test.each([
	['declaration', 'export function read() {}', 'read'],
	['arrow constant', 'export const read = () => {}', 'read'],
	['function constant', 'export const read = function () {}', 'read'],
	['named default export', 'export default function read() {}', 'read'],
	['anonymous default export', 'export default function () {}', 'default'],
	['default arrow', 'export default () => {}', 'default'],
])('requires JSDoc for a %s', (_form, code, name) => {
	expect(runOxlintFixture({ filename: helper, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(helper-jsdoc)',
				message: `Add a JSDoc block above ${name}; exported helper and util functions say what they return in JSDoc (AGENTS.md code rules).`,
			},
		],
		code,
	})
})

test.each([
	'/** Returns one. */\nexport function read() { return 1 }',
	'/** Returns one. */\nexport const read = () => 1',
	'/** Returns one. */\nexport const read = function () { return 1 }',
	'/** Returns one. */\nexport default function () { return 1 }',
	'/** Returns one. */\n// oxlint-disable-next-line no-magic-numbers\nexport const read = () => 1',
	"export { read } from './other.helper'",
	"export * from './other.helper'",
	'function read() {}',
	'const read = () => {}\nexport { read }',
	'export const count = 1',
])('accepts %s', code => {
	expect(runOxlintFixture({ filename: helper, rules, code })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code,
	})
})

test('requires a JSDoc block even when a regular block comment is present', () => {
	const code = '/* Returns one. */\nexport const read = () => 1'

	expect(runOxlintFixture({ filename: helper, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(helper-jsdoc)',
				message:
					'Add a JSDoc block above read; exported helper and util functions say what they return in JSDoc (AGENTS.md code rules).',
			},
		],
		code,
	})
})
