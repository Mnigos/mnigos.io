import { describe, expect, it } from 'vitest'
import { CONTRIBUTION_COPY } from './contribution-copy.content'

describe('CONTRIBUTION_COPY', () => {
	it('keeps exactly the four approved tooltip strings', () => {
		expect(CONTRIBUTION_COPY).toStrictEqual({
			contributionsOne: '{n} contribution',
			contributionsMany: '{n} contributions',
			noContributions: 'No contributions',
			tooltipSplit: 'GitHub {github} · GitLab {gitlab}',
		})
	})
})
