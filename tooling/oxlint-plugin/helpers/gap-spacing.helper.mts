import type { ESTree, Fix, Fixer, SourceCode } from '@oxlint/plugins'

export type GapItem = ESTree.Node | ESTree.Comment | ESTree.Token

export interface BlankRun {
	previous: GapItem
	item: GapItem
}

const LINE_BREAK_PATTERN = /\r\n?|\n/u

/** Returns the two statements with every token and comment between them, in source order. */
export function getGap(
	sourceCode: SourceCode,
	previous: ESTree.Node,
	next: ESTree.Node
): GapItem[] {
	return [
		previous,
		...sourceCode.getTokensBetween(previous, next, { includeComments: true }),
		next,
	]
}

/** Returns each pair of neighbouring gap items with at least one blank line between them. */
export function getBlankRuns(gap: readonly GapItem[]): BlankRun[] {
	return gap.flatMap((item, index) => {
		const previous = gap[index - 1]

		return previous && item.loc.start.line - previous.loc.end.line > 1
			? [{ previous, item }]
			: []
	})
}

/** Returns the first line break in the text (`\r\n`, `\r` or `\n`), or `\n` when it has none. */
export function getLineEnding(text: string) {
	return LINE_BREAK_PATTERN.exec(text)?.[0] ?? '\n'
}

/** Returns fixes that collapse each blank run to one line break, keeping its line ending and the next line's indentation. */
export function removeBlankRuns(
	fixer: Fixer,
	sourceCode: SourceCode,
	blankRuns: readonly BlankRun[]
): Fix[] {
	return blankRuns.map(({ previous: { end }, item }) => {
		const whitespace = sourceCode.text.slice(end, item.start)
		const indentation = whitespace.slice(
			Math.max(whitespace.lastIndexOf('\n'), whitespace.lastIndexOf('\r')) + 1
		)

		return fixer.replaceTextRange(
			[end, item.start],
			`${getLineEnding(whitespace)}${indentation}`
		)
	})
}

/** Returns a fix that adds an empty line after the item, using the line ending of the break that follows it. */
export function insertBlankLineAfter(
	fixer: Fixer,
	sourceCode: SourceCode,
	lineEnd: GapItem
): Fix {
	const rest = sourceCode.text.slice(lineEnd.end)

	return fixer.insertTextAfterRange(
		[lineEnd.end, lineEnd.end],
		getLineEnding(rest)
	)
}
