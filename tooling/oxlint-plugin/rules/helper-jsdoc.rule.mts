import { defineRule, type ESTree } from '@oxlint/plugins'
import { getExportedFunctions } from '../helpers/exported-function.helper.mts'

function isJsdocComment(comment: ESTree.Comment) {
	return comment.type === 'Block' && comment.value.startsWith('*')
}

/**
 * Requires a JSDoc block above every function exported from a helper or util file: an exported function declaration
 * or an exported `const` bound to an arrow or function expression. Comments between the JSDoc and the export, such as
 * lint directives, are allowed; re-exports and local functions are not checked. The config's `files` globs say which
 * files are helper or util files.
 */
export const helperJsdocRule = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'Functions exported from helper and util files have a JSDoc block.',
		},
		messages: {
			missingJsdoc:
				'Add a JSDoc block above {{ name }}; exported helper and util functions say what they return in JSDoc (AGENTS.md code rules).',
		},
	},
	create(context) {
		function checkExport(
			node: ESTree.ExportDefaultDeclaration | ESTree.ExportNamedDeclaration
		) {
			const functions = getExportedFunctions(node)

			if (
				functions.length === 0 ||
				context.sourceCode.getCommentsBefore(node).some(isJsdocComment)
			)
				return

			for (const { name } of functions)
				context.report({ node, messageId: 'missingJsdoc', data: { name } })
		}

		return {
			ExportNamedDeclaration: checkExport,
			ExportDefaultDeclaration: checkExport,
		}
	},
})
