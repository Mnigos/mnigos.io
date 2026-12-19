import type { Job } from '../../profile/domain/profile.schemas'

export type JobGroupRow =
	| { term: string; text: string }
	| { term: string; items: string[] }

/** The rows of a job: a titled group becomes one row with its items, an untitled one gives a row per item. */
export function getJobGroupRows(groups: Job['groups']) {
	return groups.flatMap<JobGroupRow>(({ title, items }) =>
		title === undefined
			? items.map(item => ({ term: item.title ?? '', text: item.text }))
			: [{ term: title, items: items.map(({ text }) => text) }]
	)
}
