import { runOxlintFixture } from '../helpers/oxlint-runner.helper.mts'

const rules = ['no-self-keyed-satisfies'] as const
const filename = 'values.ts'

test.each([
	"const values = { a: 1, b: 2 } as const satisfies Record<'b' | 'a', number>",
	"const values = { a: 1 } satisfies Record<'a', number>",
	'const values = { 1: "one", 2: "two" } satisfies Record<1 | 2, string>',
	'const values = { a: 1, b: 2 } satisfies { a: number; b: number }',
	"const values = { a: { x: 1, y: 2 } } satisfies Record<string, Record<'x' | 'y', number>>",
])('reports redundant property keys in %s', code => {
	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(no-self-keyed-satisfies)',
				message:
					'This type re-lists the object’s own keys and checks nothing; use a bare as const or satisfy a named type (AGENTS.md code rules).',
			},
		],
		code,
	})
})

test.each([
	"import type { Keys } from './keys'\nconst values = { a: 1, b: 2 } as const satisfies Record<Keys, number>",
	"import type { Values } from './values.types'\nconst values = { a: 1, b: 2 } as const satisfies Values",
	'const values = { a: 1, b: 2 } as const',
	'const values = { a: 1, b: 2 } satisfies Record<string, number>',
	"const values = { a: 1, b: 2 } satisfies Record<'a' | 'c', number>",
])('allows %s', code => {
	expect(runOxlintFixture({ filename, rules, code })).toStrictEqual({
		status: 0,
		diagnostics: [],
		code,
	})
})
