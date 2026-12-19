import { defineRule, type Fixer } from '@oxlint/plugins'
import {
	getBlankRuns,
	getGap,
	removeBlankRuns,
} from '../helpers/gap-spacing.helper.mts'
import {
	getInferredAliases,
	isInAliasRun,
	type ProgramStatement,
} from '../helpers/inferred-type-placement.helper.mts'

/**
 * Keeps each module-level type alias inferred from a Zod schema (`z.infer`, `z.input` or `z.output` of
 * `typeof schema`) in the run of statements directly under that schema, so several aliases of one schema may follow
 * it, with no blank line between the schema and its aliases. A misplaced alias is only reported; a blank line is
 * reported and fixed. Imported, destructured and function-local schemas and nested types such as
 * `Omit<z.infer<typeof schema>, 'id'>` are not checked.
 */
export const inferredTypePlacementRule = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'Types inferred from a Zod schema sit directly under that schema.',
		},
		fixable: 'whitespace',
		messages: {
			misplacedInferredType:
				'Declare type {{ name }} directly under {{ source }}, the schema it is inferred from (AGENTS.md code rules).',
			blankLineBeforeInferredType:
				'Remove the blank line above type {{ name }}; it stays attached to {{ source }}, the schema it is inferred from (AGENTS.md code rules).',
		},
	},
	create(context) {
		const { sourceCode } = context

		function checkBlankLines(
			previous: ProgramStatement,
			statement: ProgramStatement,
			data: Record<string, string>
		) {
			const blankRuns = getBlankRuns(getGap(sourceCode, previous, statement))

			if (blankRuns.length === 0) return

			context.report({
				node: statement,
				messageId: 'blankLineBeforeInferredType',
				data,
				fix: (fixer: Fixer) => removeBlankRuns(fixer, sourceCode, blankRuns),
			})
		}

		return {
			Program(program) {
				const aliases = getInferredAliases(program)

				for (const [index, alias] of aliases.entries()) {
					const statement = program.body[index]

					if (!(alias && statement)) continue

					const data = { name: alias.name, source: alias.source }
					const previous = isInAliasRun(aliases, index)
						? program.body[index - 1]
						: undefined

					if (previous) checkBlankLines(previous, statement, data)
					else
						context.report({
							node: statement,
							messageId: 'misplacedInferredType',
							data,
						})
				}
			},
		}
	},
})
