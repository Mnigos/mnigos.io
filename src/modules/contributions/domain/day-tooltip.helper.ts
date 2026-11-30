import type {
	ContributionDayCell,
	DayTooltip,
	DayTooltipCopy,
} from './contribution.types'

const dateFormat = new Intl.DateTimeFormat('en-US', {
	weekday: 'short',
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC',
})
const numberFormat = new Intl.NumberFormat('en-US')

/** `2026-11-18` becomes `Wed, 18 Nov 2026`; built from parts because en-GB writes September as `Sept`. */
function formatDayDate(date: string) {
	const parts = Object.fromEntries(
		dateFormat
			.formatToParts(new Date(date))
			.map(({ type, value }) => [type, value])
	)

	return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`
}

/** Replaces each `{key}` in `template` with the value grouped in en-US. */
function fillTemplate(
	template: string,
	values: Readonly<Record<string, number>>
) {
	return template.replaceAll(/\{(\w+)\}/gu, (placeholder, key: string) => {
		const value = values[key]

		return value === undefined ? placeholder : numberFormat.format(value)
	})
}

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
