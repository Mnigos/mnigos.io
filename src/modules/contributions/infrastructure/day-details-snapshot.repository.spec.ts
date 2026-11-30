import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	stat,
	utimes,
	writeFile,
} from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
	type DayDetailYear,
	dayDetailYearSchema,
} from '../domain/day-detail.schemas'
import {
	readDayDetailSnapshot,
	writeDayDetailSnapshot,
} from './contributions-snapshot.repository'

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
let directory: string

beforeEach(async () => {
	await mkdir('/tmp/MNG-31', { recursive: true })
	directory = await mkdtemp('/tmp/MNG-31/day-detail-tests-')
})

afterEach(async () => {
	await rm(directory, { recursive: true, force: true })
})

describe('day detail snapshots', () => {
	it('reads a missing year as empty and creates a new year file', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		expect(await readDayDetailSnapshot(path)).toEqual({
			repositories: {},
			days: {},
		})
		expect(await writeDayDetailSnapshot(path, detail)).toBe(true)
		expect(await readDayDetailSnapshot(path)).toEqual(detail)
	})

	it('keeps unchanged content byte-identical without changing the file timestamp', async () => {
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

	it('writes repository ids, dates and nested repository ids in stable sorted order', async () => {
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

	it('escapes both dash characters in titles and headlines and round-trips the original text', async () => {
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

	it('rejects malformed stored detail rather than silently accepting it', async () => {
		const path = join(directory, 'day-details-2026.snapshot.json')
		await writeFile(
			path,
			JSON.stringify({ ...detail, days: { 'not-a-date': {} } })
		)
		await expect(readDayDetailSnapshot(path)).rejects.toThrow()
	})

	it('parses every committed year with the schema without fixing daily totals', async () => {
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
