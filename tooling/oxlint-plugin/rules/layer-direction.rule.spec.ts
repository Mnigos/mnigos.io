import { runOxlintFixture } from '../helpers/oxlint-runner.helper.mts'

const rules = ['layer-direction'] as const

function layerFile(layer: string) {
	return `src/modules/blog/${layer}/post.ts`
}

test.each([
	'astro',
	'astro:content',
	'@astrojs/rss',
	'node:fs',
	'fs',
	'@octokit/rest',
	'@resvg/resvg-js',
	'satori',
	'@t3-oss/env-core',
])('rejects a domain import from %s', source => {
	const code = `import ${JSON.stringify(source)}`

	expect(
		runOxlintFixture({ filename: layerFile('domain'), rules, code })
	).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(layer-direction)',
				message: `Domain files import no Astro, Node, GitHub, rendering or env package; move the code using ${source} into infrastructure/ or presentation/ (AGENTS.md boundaries).`,
			},
		],
		code,
	})
})

test.each([
	['domain', '../content/post', 'content'],
	['domain', '../../profile/infrastructure/reader', 'infrastructure'],
	['domain', '../presentation/post', 'presentation'],
	['content', '../infrastructure/reader', 'infrastructure'],
	['content', '../presentation/post', 'presentation'],
	['infrastructure', '../presentation/post', 'presentation'],
])('rejects %s importing %s', (layer, source, target) => {
	const code = `import ${JSON.stringify(source)}`

	expect(
		runOxlintFixture({ filename: layerFile(layer), rules, code })
	).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(layer-direction)',
				message: `${layer}/ files import nothing from ${target}/; move the shared type or rule into domain/ (AGENTS.md boundaries).`,
			},
		],
		code,
	})
})

test.each([
	['domain', ['zod', './other', '../../profile/domain/profile']],
	['content', ['../domain/post', '../../profile/content/profile']],
	[
		'infrastructure',
		['../domain/post', '../content/post', './reader', 'astro:content'],
	],
	[
		'presentation',
		['../domain/post', '../content/post', '../infrastructure/post', './view'],
	],
])('allows imports in the %s layer', (layer, sources) => {
	const code = sources
		.map(source => `import ${JSON.stringify(source)}`)
		.join('\n')

	expect(
		runOxlintFixture({ filename: layerFile(layer), rules, code })
	).toStrictEqual({
		status: 0,
		diagnostics: [],
		code,
	})
})

test.each([
	"export { read } from '../infrastructure/reader'",
	"export * from '../infrastructure/reader'",
	"const load = () => import('../infrastructure/reader')",
	"type Reader = import('../infrastructure/reader').Reader",
])('checks alternate dependency syntax %s', code => {
	expect(
		runOxlintFixture({ filename: layerFile('domain'), rules, code })
	).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(layer-direction)',
				message:
					'domain/ files import nothing from infrastructure/; move the shared type or rule into domain/ (AGENTS.md boundaries).',
			},
		],
		code,
	})
})

test('rejects a Node import type in domain', () => {
	const code = "type Stats = import('node:fs').Stats"

	expect(
		runOxlintFixture({ filename: layerFile('domain'), rules, code })
	).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(layer-direction)',
				message:
					'Domain files import no Astro, Node, GitHub, rendering or env package; move the code using node:fs into infrastructure/ or presentation/ (AGENTS.md boundaries).',
			},
		],
		code,
	})
})

test('rejects a typeof import from presentation in infrastructure', () => {
	const code = "type Page = typeof import('../presentation/page').Page"

	expect(
		runOxlintFixture({ filename: layerFile('infrastructure'), rules, code })
	).toStrictEqual({
		status: 1,
		diagnostics: [
			{
				code: 'mnigos(layer-direction)',
				message:
					'infrastructure/ files import nothing from presentation/; move the shared type or rule into domain/ (AGENTS.md boundaries).',
			},
		],
		code,
	})
})

test('exempts a domain spec from package and layer restrictions', () => {
	const code = "import 'node:fs'\nimport '../presentation/post'"

	expect(
		runOxlintFixture({
			filename: 'src/modules/blog/domain/post.spec.ts',
			rules,
			code,
		})
	).toStrictEqual({ status: 0, diagnostics: [], code })
})
