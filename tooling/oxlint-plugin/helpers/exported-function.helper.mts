import type { ESTree } from '@oxlint/plugins'

type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function

export interface ExportedFunction {
	name: string
	node: FunctionNode
}

function isFunctionExpression(
	node: ESTree.Node | null | undefined
): node is ESTree.ArrowFunctionExpression | ESTree.Function {
	return (
		node?.type === 'ArrowFunctionExpression' ||
		node?.type === 'FunctionExpression'
	)
}

/**
 * Returns the functions an export declaration exports by name: an exported
 * function declaration, including a default export, or an exported `const`
 * bound to an arrow or function expression. Re-exports and other values
 * return an empty list.
 */
export function getExportedFunctions(
	node: ESTree.ExportDefaultDeclaration | ESTree.ExportNamedDeclaration
): ExportedFunction[] {
	const { declaration } = node

	if (node.type === 'ExportDefaultDeclaration') {
		if (declaration?.type === 'FunctionDeclaration')
			return [{ name: declaration.id?.name ?? 'default', node: declaration }]
		return isFunctionExpression(declaration)
			? [{ name: 'default', node: declaration }]
			: []
	}

	if (declaration?.type === 'FunctionDeclaration')
		return declaration.id
			? [{ name: declaration.id.name, node: declaration }]
			: []
	if (declaration?.type !== 'VariableDeclaration') return []

	return declaration.declarations.flatMap(({ id, init }) =>
		id.type === 'Identifier' && isFunctionExpression(init)
			? [{ name: id.name, node: init }]
			: []
	)
}
