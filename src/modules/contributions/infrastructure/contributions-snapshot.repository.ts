import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import type { ContributionYear, DayCounts } from '../domain/contribution.types'
import {
	type DayDetailYear,
	dayDetailYearSchema,
} from '../domain/day-detail.schemas'

/** `bun run check` bans en and em dashes in tracked files and a title from GitHub may hold one, so the JSON escapes them. */
const DASH_PATTERN = new RegExp(
	`[${String.fromCodePoint(0x20_13, 0x20_14)}]`,
	'gu'
)

/** Keeps the file, `generatedAt` included, when `value` equals the stored `key`, so the daily refresh commits only new numbers. Returns whether it wrote. */
async function writeSnapshot(
	path: string,
	key: string,
	value: unknown,
	json: string,
	now: Date
) {
	const current: unknown = JSON.parse(await readFile(path, 'utf-8'))

	if (
		typeof current === 'object' &&
		current !== null &&
		key in current &&
		isDeepStrictEqual(Reflect.get(current, key), value)
	)
		return false

	await writeFile(
		path,
		`{\n  "generatedAt": "${now.toISOString()}",\n  "${key}": ${json}\n}\n`
	)
	return true
}

export async function writeContributionSnapshot(
	path: string,
	years: readonly ContributionYear[],
	now: Date
) {
	const yearLines = years.map(year => `    ${JSON.stringify(year)}`)

	return await writeSnapshot(
		path,
		'years',
		years,
		`[\n${yearLines.join(',\n')}\n  ]`,
		now
	)
}

export async function writeDayCountsSnapshot(
	path: string,
	days: DayCounts,
	now: Date
) {
	const dayLines = Object.entries(days).map(
		([date, count]) => `    "${date}": ${count}`
	)

	return await writeSnapshot(
		path,
		'days',
		days,
		`{\n${dayLines.join(',\n')}\n  }`,
		now
	)
}

/** A year without a file yet, such as a new year on January 1, reads as empty. */
export async function readDayDetailSnapshot(path: string) {
	return existsSync(path)
		? dayDetailYearSchema.parse(JSON.parse(await readFile(path, 'utf-8')))
		: { repositories: {}, days: {} }
}

function sortEntries<TValue>(record: Readonly<Record<string, TValue>>) {
	return Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b))
}

function formatEntries(entries: [string, unknown][]) {
	return entries.length === 0
		? '{}'
		: `{\n${entries.map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(',\n')}\n  }`
}

/** One line per repository and per day keeps the daily diff to the days that changed. Returns whether it wrote. */
export async function writeDayDetailSnapshot(
	path: string,
	{ repositories, days }: DayDetailYear
) {
	const json =
		`{\n  "repositories": ${formatEntries(sortEntries(repositories))},\n  "days": ${formatEntries(sortEntries(days).map(([date, day]) => [date, Object.fromEntries(sortEntries(day))]))}\n}\n`.replace(
			DASH_PATTERN,
			dash => `\\u${dash.codePointAt(0)?.toString(16) ?? ''}`
		)
	if (existsSync(path) && (await readFile(path, 'utf-8')) === json) return false

	await writeFile(path, json)
	return true
}
