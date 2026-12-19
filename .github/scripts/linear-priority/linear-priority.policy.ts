import type { OpenPull } from './linear-priority.schemas'

export const REPOSITORY = 'mnigos/mnigos.io'
export const LINEAR_TEAM_KEY = 'MNG'
const TICKET_BRANCH_PATTERN = /^mng-(\d+)(?:-|$)/iu

export interface PriorityLabel {
	name: string
	color: string
	description: string
}

export interface LabelChanges {
	add?: PriorityLabel
	remove: string[]
}

/** One label per Linear priority value; Linear's 0 ("No priority") has no label. */
export const PRIORITY_LABELS: Readonly<Record<number, PriorityLabel>> = {
	1: {
		name: 'Urgent Priority',
		color: 'FC7840',
		description: 'Linear priority of the linked MNG ticket: Urgent.',
	},
	2: {
		name: 'High Priority',
		color: '5E6AD2',
		description: 'Linear priority of the linked MNG ticket: High.',
	},
	3: {
		name: 'Medium Priority',
		color: '949CEB',
		description: 'Linear priority of the linked MNG ticket: Medium.',
	},
	4: {
		name: 'Low Priority',
		color: 'C9CDF5',
		description: 'Linear priority of the linked MNG ticket: Low.',
	},
}
const PRIORITY_LABEL_NAMES = new Set(
	Object.values(PRIORITY_LABELS).map(label => label.name)
)

/** The MNG ticket number a Linear-generated branch name (`mng-42-...`) points at. */
export function getTicketNumber(branch: string) {
	const match = TICKET_BRANCH_PATTERN.exec(branch)

	return match ? Number(match[1]) : undefined
}

/** Whether the PR's branch lives in this repository; a fork's branch name is not trusted to point at an MNG ticket. */
export function isSameRepositoryPull(head: OpenPull['head']) {
	return head.repo?.full_name.toLowerCase() === REPOSITORY
}

/** Plans the priority label changes for one PR; labels outside the priority set are never touched. */
export function planLabelChanges(
	currentLabels: readonly string[],
	priority: number
): LabelChanges {
	const wanted = PRIORITY_LABELS[priority]
	const remove = currentLabels.filter(
		name => PRIORITY_LABEL_NAMES.has(name) && name !== wanted?.name
	)
	const add =
		wanted && !currentLabels.includes(wanted.name) ? wanted : undefined

	return { add, remove }
}
