import { describe, expect, test } from 'vitest'
import { PROFILE } from '../content/profile.content'
import { type Profile, profileSchema } from './profile.schemas'

describe('job roles in profileSchema', () => {
	test.each<{
		name: string
		index: number
		roles: Profile['jobs'][number]['roles']
	}>([
		{
			name: 'a first role starting after the job',
			index: 0,
			roles: [{ title: 'Fullstack Developer', start: '2025-07' }],
		},
		{
			name: 'roles oldest first',
			index: 0,
			roles: [
				{ title: 'Fullstack Developer', start: '2025-06' },
				{ title: 'Lead Product Engineer', start: '2026-12' },
			],
		},
		{ name: 'no roles', index: 0, roles: [] },
		{
			name: 'a role starting after the job ends',
			index: 1,
			roles: [
				{ title: 'Lead', start: '2025-08' },
				{ title: 'Frontend Developer', start: '2024-10' },
			],
		},
	])('rejects $name', ({ index, roles }) => {
		const profile = structuredClone(PROFILE)
		profile.jobs[index].roles = roles

		const result = profileSchema.safeParse(profile)

		expect(result.success).toBe(false)
		expect(result.error?.issues.map(issue => issue.path)).toContainEqual([
			'jobs',
			index,
			'roles',
		])
	})
})
