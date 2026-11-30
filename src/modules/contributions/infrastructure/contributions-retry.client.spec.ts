import { inspect } from 'node:util'
import { graphql } from '@octokit/graphql'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GitHubContributionsError, requestGitHub } from './contributions.client'

function stubGitHubRequest(fetchMock: typeof fetch) {
	vi.stubGlobal('fetch', fetchMock)
	return graphql.defaults({ request: { fetch } })
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('requestGitHub', () => {
	const label = 'Test GitHub request'
	const query = 'query { viewer { login } }'
	const data = { viewer: { login: 'example-user' } }
	const responseMessage = 'Private response details'

	it('retries one HTTP 502 and returns the successful response data', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json({ message: responseMessage }, { status: 502 })
			)
			.mockResolvedValueOnce(Response.json({ data }))
		const request = stubGitHubRequest(fetchMock)

		await expect(requestGitHub(request, label, query, {})).resolves.toEqual(
			data
		)
		expect(fetchMock).toHaveBeenCalledTimes(2)
	})

	it('retries one network error and returns the successful response data', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockRejectedValueOnce(new TypeError('Connection dropped'))
			.mockResolvedValueOnce(Response.json({ data }))
		const request = stubGitHubRequest(fetchMock)

		await expect(requestGitHub(request, label, query, {})).resolves.toEqual(
			data
		)
		expect(fetchMock).toHaveBeenCalledTimes(2)
	})

	it.each([
		{
			name: 'two HTTP 502 failures',
			response: () =>
				Response.json({ message: responseMessage }, { status: 502 }),
			reason: 'HTTP 502',
			requests: 2,
		},
		{
			name: 'an HTTP 401 failure',
			response: () =>
				Response.json({ message: responseMessage }, { status: 401 }),
			reason:
				'HTTP 401, GitHub rejected GH_CONTRIBUTIONS_TOKEN. Create a classic token with the read:user scope, store it with `gh secret set GH_CONTRIBUTIONS_TOKEN --repo Mnigos/mnigos.io`, then rerun the workflow (docs/deploy.md)',
			requests: 1,
		},
		{
			name: 'a GraphQL failure',
			response: () => Response.json({ errors: [{ message: responseMessage }] }),
			reason: 'GraphQL error',
			requests: 1,
		},
	])(
		'sanitizes $name after exactly $requests requests',
		async ({ response, reason, requests }) => {
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockImplementation(async () => response())
			const request = stubGitHubRequest(fetchMock)
			const failure = await requestGitHub(request, label, query, {}).catch(
				(error: unknown) => error
			)

			expect(fetchMock).toHaveBeenCalledTimes(requests)
			expect(failure).toBeInstanceOf(GitHubContributionsError)
			expect(inspect(failure, { depth: Infinity })).not.toContain(
				responseMessage
			)
			expect(failure).not.toHaveProperty('cause')
			expect(String(failure)).toBe(
				`GitHubContributionsError: ${label}: ${reason}`
			)
		}
	)
})
