import { isBuiltin } from 'node:module'
import { posix } from 'node:path'
import { defineRule, type ESTree } from '@oxlint/plugins'
import {
	getModulePath,
	isModuleLayer,
	type ModuleLayer,
	toFilePath,
} from '../helpers/file-role.helper.mts'

interface ImportUse {
	node: ESTree.Node
	source: string
}

/** Packages that read the outside world, render or run a framework, none of which the domain may depend on. */
const DOMAIN_FORBIDDEN_PACKAGES = [
	'astro',
	'astro:',
	'@astrojs/',
	'node:',
	'@octokit/',
	'@resvg/',
	'satori',
	'@t3-oss/env-core',
] as const

/** The layers each layer may not import from; `presentation/` composes the others and imports from all of them. */
const FORBIDDEN_LAYERS = {
	domain: ['infrastructure', 'presentation', 'content'],
	content: ['infrastructure', 'presentation'],
	infrastructure: ['presentation'],
	presentation: [],
} as const satisfies Record<ModuleLayer, readonly ModuleLayer[]>

const SPEC_FILE_PATTERN = /\.spec\.[cm]?ts$/u

function matchesPackage(source: string, pattern: string) {
	if (pattern.endsWith(':') || pattern.endsWith('/'))
		return source.startsWith(pattern)

	return source === pattern || source.startsWith(`${pattern}/`)
}

function isForbiddenDomainPackage(source: string) {
	return (
		isBuiltin(source) ||
		DOMAIN_FORBIDDEN_PACKAGES.some(pattern => matchesPackage(source, pattern))
	)
}

function getStringSource(node: ESTree.ImportExpression) {
	return node.source.type === 'Literal' && typeof node.source.value === 'string'
		? node.source.value
		: undefined
}

/**
 * Enforces the layer direction inside `src/modules/<module>/`: `domain/` imports no Astro, Node, GitHub, rendering or
 * env package and no other layer; `content/` imports nothing from `infrastructure/` or `presentation/`;
 * `infrastructure/` imports nothing from `presentation/`. Type-only `import('...')` types count as imports. Specs are
 * exempt, and so is `presentation/`.
 */
export const layerDirectionRule = defineRule({
	meta: {
		type: 'problem',
		docs: {
			description:
				'Module layers import only in the allowed direction: the domain stays pure and nothing imports presentation.',
		},
		messages: {
			domainPackage:
				'Domain files import no Astro, Node, GitHub, rendering or env package; move the code using {{ source }} into infrastructure/ or presentation/ (AGENTS.md boundaries).',
			forbiddenLayer:
				'{{ layer }}/ files import nothing from {{ target }}/; move the shared type or rule into domain/ (AGENTS.md boundaries).',
		},
	},
	create(context) {
		const file = toFilePath(context.filename)
		const folder = getModulePath(file)?.folder

		if (!isModuleLayer(folder) || SPEC_FILE_PATTERN.test(file.basename))
			return {}

		const layer = folder
		const forbiddenLayers: readonly ModuleLayer[] = FORBIDDEN_LAYERS[layer]

		function getTargetLayer(source: string): ModuleLayer | undefined {
			if (!source.startsWith('.')) return undefined

			const target = getModulePath(
				toFilePath(posix.join(posix.dirname(file.path), source))
			)?.folder

			return isModuleLayer(target) ? target : undefined
		}

		function checkImport({ node, source }: ImportUse) {
			if (layer === 'domain' && isForbiddenDomainPackage(source)) {
				context.report({ node, messageId: 'domainPackage', data: { source } })
				return
			}

			const target = getTargetLayer(source)

			if (target && forbiddenLayers.includes(target))
				context.report({
					node,
					messageId: 'forbiddenLayer',
					data: { layer, target },
				})
		}

		return {
			ImportDeclaration: node =>
				checkImport({ node, source: node.source.value }),
			ExportNamedDeclaration: node => {
				if (node.source) checkImport({ node, source: node.source.value })
			},
			ExportAllDeclaration: node =>
				checkImport({ node, source: node.source.value }),
			ImportExpression: node => {
				const source = getStringSource(node)

				if (source) checkImport({ node, source })
			},
			TSImportType: node => checkImport({ node, source: node.source.value }),
		}
	},
})
