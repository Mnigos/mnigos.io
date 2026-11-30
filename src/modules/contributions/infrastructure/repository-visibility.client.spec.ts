import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GitHubContributionsError } from './contributions.client'
import {
	fetchPublicRepositoryNames,
	VISIBILITY_QUERY,
} from './repository-visibility.client'

interface RequestBody {
	query: string
	variables: { ids: string[] }
}

const token = 'fixture-visibility-token'
const privateText = 'fixture/private-project secret response title'
const publicNode = {
	id: 'R_PUBLIC',
	isPrivate: false,
	nameWithOwner: 'fixture/renamed-project',
}

function readBody(init: RequestInit | undefined) {
	if (typeof init?.body !== 'string') throw new Error('Expected a JSON body')
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the client under test writes this body
	return JSON.parse(init.body) as RequestBody
}

beforeEach(() => {
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected request'))
	)
	for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const)
		vi.spyOn(console, method).mockImplementation(() => {})
})

afterEach(() => {
	try {
		for (const method of ['info', 'log', 'warn', 'error', 'debug'] as const) {
			const printed = inspect(vi.mocked(console[method]).mock.calls)
			expect(printed).not.toContain('fixture/')
			expect(printed).not.toContain(token)
		}
	} finally {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
	}
})

describe('fetchPublicRepositoryNames', () => {
	it('sends 205 ids in batches of 100, 100 and 5 without losing any result', async () => {
		const ids = Array.from({ length: 205 }, (_, index) => `R_${index}`)
		const request = vi
			.fn<typeof fetch>()
			.mockImplementation(async (_url, init) =>
				Response.json({
					data: {
						nodes: readBody(init).variables.ids.map(id => ({
							id,
							isPrivate: false,
							nameWithOwner: `fixture/project-${id}`,
						})),
					},
				})
			)
		vi.stubGlobal('fetch', request)

		expect(await fetchPublicRepositoryNames(ids, token)).toEqual(
			Object.fromEntries(ids.map(id => [id, `fixture/project-${id}`]))
		)
		expect(request).toHaveBeenCalledTimes(3)
		const bodies = request.mock.calls.map(([_url, init]) => readBody(init))
		expect(bodies.map(({ variables }) => variables.ids.length)).toEqual([
			100, 100, 5,
		])
		expect(bodies.map(({ variables }) => variables.ids)).toEqual([
			ids.slice(0, 100),
			ids.slice(100, 200),
			ids.slice(200),
		])
		for (const body of bodies) expect(body.query).toBe(VISIBILITY_QUERY)
	})

	it.each([false, true])(
		'omits null, private and non-repository nodes and returns the renamed public repository, with NOT_FOUND %s',
		async missingError => {
			const request = vi.fn<typeof fetch>().mockResolvedValueOnce(
				Response.json({
					data: {
						nodes: [
							publicNode,
							null,
							{ id: 'R_PRIVATE', isPrivate: true, nameWithOwner: privateText },
							{},
						],
					},
					...(missingError
						? {
								errors: [
									{
										type: 'NOT_FOUND',
										path: ['nodes', 1],
										message: privateText,
									},
								],
							}
						: {}),
				})
			)
			vi.stubGlobal('fetch', request)

			expect(
				await fetchPublicRepositoryNames(
					['R_PUBLIC', 'R_GONE', 'R_PRIVATE', 'NOT_A_REPOSITORY'],
					token
				)
			).toEqual({ R_PUBLIC: 'fixture/renamed-project' })
			expect(request).toHaveBeenCalledTimes(1)
		}
	)

	it.each([
		{
			name: 'another error type',
			errors: [{ type: 'FORBIDDEN', path: ['nodes', 0] }],
		},
		{
			name: 'NOT_FOUND outside nodes',
			errors: [{ type: 'NOT_FOUND', path: ['viewer'] }],
		},
		{ name: 'NOT_FOUND without a path', errors: [{ type: 'NOT_FOUND' }] },
		{
			name: 'NOT_FOUND with an empty path',
			errors: [{ type: 'NOT_FOUND', path: [] }],
		},
		{
			name: 'mixed error types',
			errors: [
				{ type: 'NOT_FOUND', path: ['nodes', 1] },
				{ type: 'FORBIDDEN', path: ['nodes', 0] },
			],
		},
		{ name: 'an untyped error', errors: [{ path: ['nodes', 0] }] },
	])(
		'rejects $name without retrying or retaining response text',
		async ({ errors }) => {
			const request = vi.fn<typeof fetch>().mockImplementation(async () =>
				Response.json({
					data: { nodes: [publicNode, null] },
					errors: errors.map(error => ({ ...error, message: privateText })),
				})
			)
			vi.stubGlobal('fetch', request)
			const failure = await fetchPublicRepositoryNames(
				['R_PUBLIC', 'R_GONE'],
				token
			).catch((error: unknown) => error)

			expect(request).toHaveBeenCalledTimes(1)
			expect(failure).toBeInstanceOf(GitHubContributionsError)
			expect(String(failure)).toBe(
				'GitHubContributionsError: GitHub repository check: GraphQL error'
			)
			expect(failure).not.toHaveProperty('cause')
			const printed = inspect(failure, { depth: Infinity })
			for (const sensitive of [
				privateText,
				token,
				publicNode.nameWithOwner,
				VISIBILITY_QUERY,
			])
				expect(printed).not.toContain(sensitive)
		}
	)

	it('rejects NOT_FOUND on nodes without partial data', async () => {
		const request = vi.fn<typeof fetch>().mockImplementation(async () =>
			Response.json({
				errors: [
					{ type: 'NOT_FOUND', path: ['nodes', 0], message: privateText },
				],
			})
		)
		vi.stubGlobal('fetch', request)
		const failure = await fetchPublicRepositoryNames(['R_GONE'], token).catch(
			(error: unknown) => error
		)
		expect(failure).toBeInstanceOf(GitHubContributionsError)
		expect(failure).toHaveProperty(
			'message',
			'GitHub repository check: GraphQL error'
		)
		expect(inspect(failure, { depth: Infinity })).not.toContain(privateText)
		expect(request).toHaveBeenCalledTimes(1)
	})

	it('makes no request for an empty id list', async () => {
		expect(await fetchPublicRepositoryNames([], token)).toEqual({})
		expect(fetch).not.toHaveBeenCalled()
	})

	it.each([
		['a shorter answer', [publicNode]],
		['a reordered answer', [{ ...publicNode, id: 'R_OTHER' }, publicNode]],
	])('fails on %s instead of removing a repository', async (_case, nodes) => {
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValue(Response.json({ data: { nodes } }))
		vi.stubGlobal('fetch', request)

		const failure = await fetchPublicRepositoryNames(
			['R_PUBLIC', 'R_OTHER'],
			token
		).catch((error: unknown) => error)

		expect(failure).toBeInstanceOf(GitHubContributionsError)
		expect(failure).toHaveProperty(
			'message',
			'GitHub repository check: the answer did not match the ids asked for'
		)
		expect(request).toHaveBeenCalledTimes(1)
	})
})
