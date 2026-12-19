import { getMissingLabels } from './github-labels'
import {
	getChangedLines,
	getSizeLabel,
	planSizeLabelChanges,
	SIZE_LABELS,
	SNAPSHOT_EXCLUDE_PATHSPECS,
	SPEC_EXCLUDE_PATHSPECS,
	sumChangedLines,
} from './pr-size'

describe('excluded diff paths', () => {
	test('excludes generated snapshot JSON at any depth', () => {
		expect(SNAPSHOT_EXCLUDE_PATHSPECS).toStrictEqual([
			':(glob,exclude)**/*.snapshot.json',
		])
	})

	test('excludes TypeScript specs at any depth', () => {
		expect(SPEC_EXCLUDE_PATHSPECS).toStrictEqual([
			':(glob,exclude)**/*.spec.ts',
		])
	})
})

describe('sumChangedLines', () => {
	test.each([
		['empty diff', '', 0],
		['binary file', '-\t-\tpublic/logo.png\n', 0],
		[
			'multiple text and binary files',
			'4\t2\tsrc/first.ts\n-\t-\tpublic/logo.png\n0\t7\tsrc/second.ts\n',
			13,
		],
	])(
		'counts added and deleted text lines for %s',
		(_scenario, diff, expected) => {
			expect(sumChangedLines(diff)).toBe(expected)
		}
	)
})

describe('getChangedLines', () => {
	test('excludes test lines from the effective size of a mixed PR', () => {
		expect(getChangedLines(120, 25)).toStrictEqual({
			nonTest: 25,
			test: 95,
			effective: 25,
		})
	})

	test('uses test lines for the effective size of a test-only PR', () => {
		expect(getChangedLines(120, 0)).toStrictEqual({
			nonTest: 0,
			test: 120,
			effective: 120,
		})
	})
})

describe('getSizeLabel', () => {
	test.each([
		[0, 'size:XS'],
		[9, 'size:XS'],
		[10, 'size:S'],
		[29, 'size:S'],
		[30, 'size:M'],
		[99, 'size:M'],
		[100, 'size:L'],
		[499, 'size:L'],
		[500, 'size:XL'],
		[999, 'size:XL'],
		[1000, 'size:XXL'],
	])('assigns %i changed lines to %s', (lines, label) => {
		expect(getSizeLabel(lines)).toMatchObject({ name: label })
	})
})

describe('planSizeLabelChanges', () => {
	const [smallest, small, medium] = SIZE_LABELS

	test('adds the desired label and removes all other managed size labels', () => {
		expect(
			planSizeLabelChanges(
				[smallest.name, medium.name, 'bug', 'size:manual'],
				small.name
			)
		).toStrictEqual({ add: small.name, remove: [smallest.name, medium.name] })
	})

	test('keeps the existing desired label without adding it again', () => {
		expect(
			planSizeLabelChanges([small.name, medium.name, 'bug'], small.name)
		).toStrictEqual({ add: undefined, remove: [medium.name] })
	})
})

describe('getMissingLabels', () => {
	const [smallest, small, medium, large, extraLarge, largest] = SIZE_LABELS

	test('returns the definitions for only the missing labels', () => {
		expect(
			getMissingLabels(SIZE_LABELS, [
				largest.name,
				smallest.name,
				small.name,
				large.name,
				'bug',
			])
		).toStrictEqual([medium, extraLarge])
	})

	test('returns no labels when every managed label exists', () => {
		expect(
			getMissingLabels(
				SIZE_LABELS,
				SIZE_LABELS.map(label => label.name)
			)
		).toStrictEqual([])
	})
})
