import { defineRule, type ESTree } from '@oxlint/plugins'

interface RecordTypes {
	keys: string[] | undefined
	valueType: ESTree.TSType
}

function unwrapExpression(expression: ESTree.Expression): ESTree.Expression {
	if (
		expression.type === 'ParenthesizedExpression' ||
		expression.type === 'TSAsExpression'
	)
		return unwrapExpression(expression.expression)
	return expression
}

function getKeyName(
	key: ESTree.PropertyKey,
	computed: boolean
): string | undefined {
	if (computed) return undefined
	if (key.type === 'Identifier') return key.name
	if (key.type === 'Literal' && typeof key.value !== 'object')
		return String(key.value)

	return undefined
}

function getObjectEntries({
	properties,
}: ESTree.ObjectExpression): Map<string, ESTree.Expression> | undefined {
	const entries = new Map<string, ESTree.Expression>()

	for (const property of properties) {
		if (property.type !== 'Property') return undefined

		const key = getKeyName(property.key, property.computed)

		if (key === undefined) return undefined
		entries.set(key, property.value)
	}

	return entries
}

function getLiteralKeys(type: ESTree.TSType): string[] | undefined {
	if (type.type === 'TSUnionType') {
		const keys: string[] = []

		for (const member of type.types) {
			const memberKeys = getLiteralKeys(member)

			if (!memberKeys) return undefined
			keys.push(...memberKeys)
		}

		return keys
	}
	if (
		type.type === 'TSLiteralType' &&
		type.literal.type === 'Literal' &&
		(typeof type.literal.value === 'string' ||
			typeof type.literal.value === 'number')
	)
		return [String(type.literal.value)]

	return undefined
}

function getRecordTypes(type: ESTree.TSTypeReference): RecordTypes | undefined {
	const [keyType, valueType, ...rest] = type.typeArguments?.params ?? []

	if (
		type.typeName.type === 'Identifier' &&
		type.typeName.name === 'Record' &&
		keyType &&
		valueType &&
		rest.length === 0
	)
		return { keys: getLiteralKeys(keyType), valueType }

	return undefined
}

function getTypeLiteralEntries({
	members,
}: ESTree.TSTypeLiteral): Map<string, ESTree.TSType | undefined> | undefined {
	const entries = new Map<string, ESTree.TSType | undefined>()

	for (const member of members) {
		if (member.type !== 'TSPropertySignature') return undefined

		const key = getKeyName(member.key, member.computed)

		if (key === undefined) return undefined
		entries.set(key, member.typeAnnotation?.typeAnnotation)
	}

	return entries
}

function hasSameKeys(
	keys: Iterable<string>,
	objectEntries: ReadonlyMap<string, ESTree.Expression>
) {
	const keySet = new Set(keys)

	return (
		keySet.size === objectEntries.size &&
		[...keySet].every(key => objectEntries.has(key))
	)
}

/**
 * Forbids a `satisfies` type that only re-lists the object literal's own keys:
 * `Record<'a' | 'b', T>` with a literal key union, or an inline type literal
 * with plain property signatures, whose keys are exactly the object's keys, at
 * any nesting level the type spells out through `Record` values and type
 * literal properties. `Record` keyed by a named type, named interfaces and
 * library types are allowed, and objects with spreads or computed keys are
 * not checked.
 */
export const noSelfKeyedSatisfiesRule = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'satisfies types do not re-list the object literal’s own keys.',
		},
		messages: {
			selfKeyedSatisfies:
				'This type re-lists the object’s own keys and checks nothing; use a bare as const or satisfy a named type (AGENTS.md code rules).',
		},
	},
	create(context) {
		const reported = new Set<ESTree.TSType>()

		function report(type: ESTree.TSType) {
			if (reported.has(type)) return
			reported.add(type)
			context.report({ node: type, messageId: 'selfKeyedSatisfies' })
		}

		function check(expression: ESTree.Expression, type: ESTree.TSType) {
			const object = unwrapExpression(expression)
			const entries =
				object.type === 'ObjectExpression'
					? getObjectEntries(object)
					: undefined

			if (!entries) return

			if (type.type === 'TSTypeReference') {
				const record = getRecordTypes(type)

				if (!record) return
				if (record.keys && hasSameKeys(record.keys, entries)) report(type)
				for (const value of entries.values()) check(value, record.valueType)
			}
			if (type.type === 'TSTypeLiteral') {
				const typeEntries = getTypeLiteralEntries(type)

				if (!typeEntries) return
				if (hasSameKeys(typeEntries.keys(), entries)) report(type)
				for (const [key, value] of entries) {
					const valueType = typeEntries.get(key)

					if (valueType) check(value, valueType)
				}
			}
		}

		return {
			TSSatisfiesExpression: node =>
				check(node.expression, node.typeAnnotation),
		}
	},
})
