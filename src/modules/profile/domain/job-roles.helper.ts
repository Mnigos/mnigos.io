import { formatMonth } from './profile-format.helper'
import type { Job, Month } from './profile.schemas'

/** `end` is absent while the role is current. */
export interface RolePeriod {
	title: string
	start: Month
	end?: Month
}

/** Each earlier role ends in the month the next one starts, the newest one when the job ends. */
export function getRolePeriods({ roles, period }: Job): RolePeriod[] {
	return roles.map(({ title, start }, index) => {
		const end = index === 0 ? period.end : roles[index - 1]?.start

		return end === undefined ? { title, start } : { title, start, end }
	})
}

/** The newest role started by `month`, so a year with a promotion shows the role it ended in. */
export function getRoleAt({ roles }: Job, month: Month) {
	return roles.find(({ start }) => start <= month)?.title
}

/** A month range such as `03.2024 to now`. */
export function formatRange(start: Month, end?: Month) {
	return `${formatMonth(start)} to ${end ? formatMonth(end) : 'now'}`
}

/** One line per role; a single role needs no dates because the job shows them. */
export function getRoleLines(job: Job) {
	const roles = getRolePeriods(job)

	if (roles.length === 1) return roles.map(({ title }) => title)

	return roles.map(
		({ title, start, end }) => `${title} · ${formatRange(start, end)}`
	)
}
