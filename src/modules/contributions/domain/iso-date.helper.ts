export const DAY_MS = 86_400_000

/** Built on first use, so the browser bundle that only adds days never constructs it. */
let warsawDateFormat: Intl.DateTimeFormat | undefined

/** The ISO date that many days after `date`; negative days go back. */
export function addDays(date: string, days: number) {
	return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

/** The zero-based day of the year of an ISO date. */
export function getDayOfYear(date: string) {
	return (Date.parse(date) - Date.parse(`${date.slice(0, 4)}-01-01`)) / DAY_MS
}

/** 365, or 366 in a leap year. */
export function getDaysInYear(year: number) {
	return getDayOfYear(`${year}-12-31`) + 1
}

/** GitHub's calendar counts in the owner's time zone, so per-day data uses the Europe/Warsaw day of an instant. */
export function getWarsawDate(instant: string | Date) {
	warsawDateFormat ??= new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Warsaw',
	})

	return warsawDateFormat.format(new Date(instant))
}
