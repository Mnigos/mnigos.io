import {
	getTicketNumber,
	isSameRepositoryPull,
	planLabelChanges,
	PRIORITY_LABELS,
} from './linear-priority.policy'

describe('isSameRepositoryPull', () => {
	const ref = 'mng-42-align-agent-rules'

	test('accepts the same repository regardless of case', () => {
		expect(
			isSameRepositoryPull({ ref, repo: { full_name: 'Mnigos/Mnigos.io' } })
		).toBe(true)
	})

	test('rejects a fork with the same repository name and ticket branch', () => {
		expect(
			isSameRepositoryPull({ ref, repo: { full_name: 'someone/mnigos.io' } })
		).toBe(false)
	})

	test('rejects a missing head repository', () => {
		expect(isSameRepositoryPull({ ref, repo: null })).toBe(false)
	})
})

describe('getTicketNumber', () => {
	test.each(['mng-42-align-agent-rules', 'MNG-42'])(
		'extracts the ticket number from %s',
		branch => {
			expect(getTicketNumber(branch)).toBe(42)
		}
	)

	test.each(['rig-42-labels', 'feature/mng-42-labels', 'mng-42oops', 'main'])(
		'ignores %s',
		branch => {
			expect(getTicketNumber(branch)).toBeUndefined()
		}
	)
})

describe('planLabelChanges', () => {
	const managedNames = Object.values(PRIORITY_LABELS).map(label => label.name)

	test('priority zero removes managed labels and preserves unrelated labels', () => {
		expect(
			planLabelChanges(['bug', ...managedNames, 'Customer Priority'], 0)
		).toStrictEqual({ add: undefined, remove: managedNames })
	})

	test.each([
		[1, 'Urgent Priority'],
		[2, 'High Priority'],
		[3, 'Medium Priority'],
		[4, 'Low Priority'],
	])('adds priority %i as %s', (priority, name) => {
		const label = PRIORITY_LABELS[priority]

		expect(label?.name).toBe(name)
		expect(planLabelChanges(['bug'], priority)).toStrictEqual({
			add: label,
			remove: [],
		})
	})

	test('replaces an old priority and preserves unrelated labels', () => {
		expect(
			planLabelChanges(['Low Priority', 'bug', 'Customer Priority'], 1)
		).toStrictEqual({
			add: PRIORITY_LABELS[1],
			remove: ['Low Priority'],
		})
	})

	test('keeps the wanted label and removes only the stale priority label', () => {
		expect(
			planLabelChanges(['High Priority', 'Low Priority', 'bug'], 2)
		).toStrictEqual({ add: undefined, remove: ['Low Priority'] })
	})
})
