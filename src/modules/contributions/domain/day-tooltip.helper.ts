import type {
	ContributionDayCell,
	DayTooltip,
	DayTooltipCopy,
} from './contribution.types'

const numberFormat = new Intl.NumberFormat('en-US')

/** Built on first use, so the browser bundle that only fills templates never constructs it. */
let dateFormat: Intl.DateTimeFormat | undefined

function getDateParts(date: string) {
	dateFormat ??= new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC',
	})

	return Object.fromEntries(
		dateFormat
			.formatToParts(new Date(date))
			.map(({ type, value }) => [type, value])
	)
}

/** `2026-11-18` becomes `Wed, 18 Nov 2026`; built from parts because en-GB writes September as `Sept`. */
function formatDayDate(date: string) {
	const parts = getDateParts(date)

	return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`
}

/** `2026-11-12` becomes `12 Nov`, or `12 Nov 2026` when `day` is in another year. */
export function formatShortDate(date: string, day: string) {
	const parts = getDateParts(date)

	return date.slice(0, 4) === day.slice(0, 4)
		? `${parts.day} ${parts.month}`
		: `${parts.day} ${parts.month} ${parts.year}`
}

/** Replaces each `{key}` in `template` with the value grouped in en-US. */
export function fillTemplate(
	template: string,
	values: Readonly<Record<string, number>>
) {
	return template.replaceAll(/\{(\w+)\}/gu, (placeholder, key: string) => {
		const value = values[key]

		return value === undefined ? placeholder : numberFormat.format(value)
	})
}

/** The tooltip lines for one day cell, with the GitHub and GitLab split when the day has both. */
export function getDayTooltip(
	{ date, count, gitLabCount = 0 }: ContributionDayCell,
	copy: DayTooltipCopy
): DayTooltip {
	const gitHubCount = count - gitLabCount
	const countTemplate =
		count === 1 ? copy.contributionsOne : copy.contributionsMany

	return {
		date: formatDayDate(date),
		count:
			count === 0
				? copy.noContributions
				: fillTemplate(countTemplate, { n: count }),
		split:
			gitHubCount > 0 && gitLabCount > 0
				? fillTemplate(copy.tooltipSplit, {
						github: gitHubCount,
						gitlab: gitLabCount,
					})
				: undefined,
	}
}
