import {
	mkdtemp,
	readFile,
	rm,
	writeFile,
	readdir,
	stat,
	utimes,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DayCounts } from '../domain/contribution.types'
import {
	type DayDetailYear,
	dayDetailYearSchema,
} from '../domain/day-detail.schemas'
import {
	writeDayCountsSnapshot,
	writeContributionSnapshot,
	readDayDetailSnapshot,
	writeDayDetailSnapshot,
} from './contributions-snapshot.repository'
import snapshot from './contributions.snapshot.json'
import commitSnapshot from './rigtch-fm-commits.snapshot.json'

interface CommitDaysChange {
	name: string
	days: DayCounts
}

const now = new Date('2026-11-26T04:17:00.000Z')

let directory: string

beforeEach(async () => {
	directory = await mkdtemp(join(tmpdir(), 'MNG-12-contributions-'))
})

afterEach(async () => {
	await rm(directory, { recursive: true, force: true })
})

describe('writeContributionSnapshot', () => {
	test('keeps the committed snapshot byte-identical, including generatedAt, when years are unchanged', async () => {
		const original = await readFile(
			new URL('contributions.snapshot.json', import.meta.url)
		)
		const path = join(directory, 'contributions.snapshot.json')
		await writeFile(path, original)

		expect(await writeContributionSnapshot(path, snapshot.years, now)).toBe(
			false
		)
		expect(await readFile(path)).toEqual(original)
	})

	test.each([undefined, 2])(
		'preserves unchanged years and all bytes with JSON indentation %s',
		async indentation => {
			const original = JSON.stringify(snapshot, null, indentation)
			const path = join(directory, 'contributions.snapshot.json')
			await writeFile(path, original)

			expect(await writeContributionSnapshot(path, snapshot.years, now)).toBe(
				false
			)
			expect(await readFile(path, 'utf-8')).toBe(original)
		}
	)

	test.each([
		{
			name: 'a daily count with its total',
			years: snapshot.years.map((year, index) =>
				index === 0
					? {
							...year,
							total: year.total + 1,
							counts: year.counts.map((count, day) =>
								day === 0 ? count + 1 : count
							),
						}
					: year
			),
		},
		{
			name: 'only the API total',
			years: snapshot.years.map((year, index) =>
				index === 0 ? { ...year, total: year.total + 1 } : year
			),
		},
		{ name: 'the set of years', years: snapshot.years.slice(1) },
	])(
		'rewrites the timestamp and round-trips a change to $name',
		async ({ years }) => {
			const original = await readFile(
				new URL('contributions.snapshot.json', import.meta.url)
			)
			const path = join(directory, 'contributions.snapshot.json')
			await writeFile(path, original)

			expect(await writeContributionSnapshot(path, years, now)).toBe(true)
			const written = await readFile(path, 'utf-8')
			expect(JSON.parse(written)).toEqual({
				generatedAt: now.toISOString(),
				years,
			})
			expect(written.split('\n')).toEqual([
				'{',
				`  "generatedAt": "${now.toISOString()}",`,
				'  "years": [',
				...years.map(
					(year, index) =>
						`    ${JSON.stringify(year)}${index === years.length - 1 ? '' : ','}`
				),
				'  ]',
				'}',
				'',
			])
			expect(
				await writeContributionSnapshot(
					path,
					years,
					new Date('2026-11-27T04:17:00.000Z')
				)
			).toBe(false)
			expect(await readFile(path, 'utf-8')).toBe(written)
		}
	)
})

describe('writeDayCountsSnapshot', () => {
	test('keeps the committed snapshot byte-identical, including generatedAt, when days are unchanged', async () => {
		const original = await readFile(
			new URL('rigtch-fm-commits.snapshot.json', import.meta.url)
		)
		const path = join(directory, 'rigtch-fm-commits.snapshot.json')
		await writeFile(path, original)

		expect(await writeDayCountsSnapshot(path, commitSnapshot.days, now)).toBe(
			false
		)
		expect(await readFile(path)).toEqual(original)
	})

	test.each([undefined, 2])(
		'preserves unchanged days and all bytes with JSON indentation %s',
		async indentation => {
			const original = JSON.stringify(
				{
					generatedAt: '2025-01-01T00:00:00.000Z',
					days: { '2025-01-01': 3, '2025-01-02': 5 },
				},
				null,
				indentation
			)
			const path = join(directory, 'days.snapshot.json')
			await writeFile(path, original)

			expect(
				await writeDayCountsSnapshot(
					path,
					{ '2025-01-02': 5, '2025-01-01': 3 },
					now
				)
			).toBe(false)
			expect(await readFile(path, 'utf-8')).toBe(original)
		}
	)

	test.each<CommitDaysChange>([
		{ name: 'a count', days: { '2025-01-01': 4 } },
		{ name: 'an added date', days: { '2025-01-01': 3, '2025-01-02': 5 } },
		{ name: 'a removed date', days: {} },
	])(
		'rewrites the timestamp and round-trips a change to $name',
		async ({ days }) => {
			const path = join(directory, 'days.snapshot.json')
			await writeFile(
				path,
				JSON.stringify({
					generatedAt: '2025-01-01T00:00:00.000Z',
					days: { '2025-01-01': 3 },
				})
			)

			expect(await writeDayCountsSnapshot(path, days, now)).toBe(true)
			const written = await readFile(path, 'utf-8')
			expect(JSON.parse(written)).toEqual({
				generatedAt: now.toISOString(),
				days,
			})
			expect(
				await writeDayCountsSnapshot(
					path,
					days,
					new Date('2026-11-27T04:17:00.000Z')
				)
			).toBe(false)
			expect(await readFile(path, 'utf-8')).toBe(written)
		}
	)
})

const oid = 'a'.repeat(40)

const repositoryDay = {
	counts: [3, 1, 0, 0, 0],
	pullRequests: [[2, 'Fixture pull']],
	commits: [[oid, 'Fixture commit', 2]],
} satisfies DayDetailYear['days'][string][string]

const detail: DayDetailYear = {
	repositories: { R_FIXTURE: 'fixture/project' },
	days: { '2026-01-01': { R_FIXTURE: repositoryDay } },
}

describe('day detail snapshots', () => {
	test('reads a missing year as empty and creates a new year file', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		expect(await readDayDetailSnapshot(path)).toEqual({
			repositories: {},
			days: {},
		})
		expect(await writeDayDetailSnapshot(path, detail)).toBe(true)
		expect(await readDayDetailSnapshot(path)).toEqual(detail)
	})

	test('keeps unchanged content byte-identical without changing the file timestamp', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		await writeDayDetailSnapshot(path, detail)
		const oldTime = new Date('2000-01-01T00:00:00Z')
		await utimes(path, oldTime, oldTime)
		const before = await stat(path)
		const original = await readFile(path, 'utf-8')
		expect(await writeDayDetailSnapshot(path, structuredClone(detail))).toBe(
			false
		)
		expect(await readFile(path, 'utf-8')).toBe(original)
		const after = await stat(path)
		expect(after.mtimeMs).toBe(before.mtimeMs)
	})

	test('writes repository ids, dates and nested repository ids in stable sorted order', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		const unsorted: DayDetailYear = {
			repositories: { R_Z: 'fixture/last', R_A: 'fixture/first' },
			days: {
				'2026-01-02': { R_Z: repositoryDay, R_A: repositoryDay },
				'2026-01-01': { R_Z: repositoryDay, R_A: repositoryDay },
			},
		}
		await writeDayDetailSnapshot(path, unsorted)
		const written = await readFile(path, 'utf-8')
		const parsed = dayDetailYearSchema.parse(JSON.parse(written))
		expect(Object.keys(parsed.repositories)).toEqual(['R_A', 'R_Z'])
		expect(Object.keys(parsed.days)).toEqual(['2026-01-01', '2026-01-02'])
		for (const day of Object.values(parsed.days))
			expect(Object.keys(day)).toEqual(['R_A', 'R_Z'])
		const reordered: DayDetailYear = {
			repositories: { R_A: 'fixture/first', R_Z: 'fixture/last' },
			days: {
				'2026-01-01': { R_A: repositoryDay, R_Z: repositoryDay },
				'2026-01-02': { R_A: repositoryDay, R_Z: repositoryDay },
			},
		}
		expect(await writeDayDetailSnapshot(path, reordered)).toBe(false)
		expect(await readFile(path, 'utf-8')).toBe(written)
	})

	test('escapes both dash characters in titles and headlines and round-trips the original text', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		const title = 'Fixture \u2014 title \u2013 text'
		const withDashes: DayDetailYear = {
			...detail,
			days: {
				'2026-01-01': {
					R_FIXTURE: {
						...repositoryDay,
						pullRequests: [[2, title]],
						commits: [[oid, title, 2]],
					},
				},
			},
		}
		await writeDayDetailSnapshot(path, withDashes)
		const written = await readFile(path, 'utf-8')
		expect(written).not.toContain('\u2014')
		expect(written).not.toContain('\u2013')
		expect(written).toContain('\\u2014')
		expect(written).toContain('\\u2013')
		expect(await readDayDetailSnapshot(path)).toEqual(withDashes)
	})

	test('rejects malformed stored detail rather than silently accepting it', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		await writeFile(
			path,
			JSON.stringify({ ...detail, days: { 'not-a-date': {} } })
		)
		await expect(readDayDetailSnapshot(path)).rejects.toThrow()
	})

	test('parses every committed year with the schema without fixing daily totals', async () => {
		const base = new URL('./', import.meta.url)
		const entries = await readdir(base)
		const files = entries
			.filter(name => /^day-details-\d{4}\.snapshot\.json$/u.test(name))
			.toSorted()
		expect(files.length).toBeGreaterThan(0)
		expect(files[0]).toBe('day-details-2021.snapshot.json')
		await Promise.all(
			files.map(async file => {
				const parsed = dayDetailYearSchema.safeParse(
					JSON.parse(await readFile(new URL(file, base), 'utf-8'))
				)
				expect(parsed.success, file).toBe(true)
			})
		)
	})
})
