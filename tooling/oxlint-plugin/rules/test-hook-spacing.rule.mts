import { defineRule, type ESTree, type Fixer } from '@oxlint/plugins'
import {
	getBlankRuns,
	getGap,
	insertBlankLineAfter,
} from '../helpers/gap-spacing.helper.mts'

type BodyStatement = ESTree.Program['body'][number]

const LIFECYCLE_HOOKS = new Set([
	'beforeEach',
	'afterEach',
	'beforeAll',
	'afterAll',
])

function isLifecycleHook(statement: BodyStatement) {
	return (
		statement.type === 'ExpressionStatement' &&
		statement.expression.type === 'CallExpression' &&
		statement.expression.callee.type === 'Identifier' &&
		LIFECYCLE_HOOKS.has(statement.expression.callee.name)
	)
}

/**
 * Keeps lifecycle hooks (`beforeEach`, `afterEach`, `beforeAll`, `afterAll`) apart from their sibling statements: a
 * hook needs a blank line before and after it, consecutive hooks included, unless it opens or closes its block. An
 * own-line comment above a hook belongs to it, so the blank line goes above the comment. A hook that shares a line
 * with its sibling is reported without a fix, since splitting the line is a formatter's job.
 */
export const testHookSpacingRule = defineRule({
	meta: {
		type: 'layout',
		docs: {
			description:
				'Lifecycle hooks are separated from sibling statements by a blank line.',
		},
		fixable: 'whitespace',
		messages: {
			missingBlankLineAroundHook:
				'Separate lifecycle hooks from sibling statements with a blank line (AGENTS.md testing).',
		},
	},
	create(context) {
		const { sourceCode } = context

		function checkPair(previous: BodyStatement, next: BodyStatement) {
			if (!(isLifecycleHook(previous) || isLifecycleHook(next))) return

			const gap = getGap(sourceCode, previous, next)

			if (getBlankRuns(gap).length > 0) return

			const ownLineIndex = gap.findIndex(
				item => item.loc.start.line > previous.loc.end.line
			)
			const lineEnd = ownLineIndex > 0 ? gap[ownLineIndex - 1] : undefined

			if (!lineEnd) {
				context.report({ node: next, messageId: 'missingBlankLineAroundHook' })
				return
			}

			context.report({
				node: next,
				messageId: 'missingBlankLineAroundHook',
				fix: (fixer: Fixer) => insertBlankLineAfter(fixer, sourceCode, lineEnd),
			})
		}

		function checkBody(body: readonly BodyStatement[]) {
			for (const [index, statement] of body.entries()) {
				const previous = body[index - 1]

				if (previous) checkPair(previous, statement)
			}
		}

		return {
			Program(node) {
				checkBody(node.body)
			},
			BlockStatement(node) {
				checkBody(node.body)
			},
		}
	},
})
