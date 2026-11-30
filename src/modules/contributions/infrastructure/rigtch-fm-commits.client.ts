import { z } from 'zod'
import { getCommitYears } from '../domain/commit-days.helper'
import { getWarsawDate } from '../domain/iso-date.helper'
import { TOKEN_EXPIRATION_HEADER } from './contributions.client'
import archive from './rigtch-fm-archive-commits.snapshot.json'
import monorepo from './rigtch-fm-commits.snapshot.json'

const COMMITS_URL =
	'https://api.github.com/repos/Rigtch/rigtch.fm/commits?author=Mnigos&per_page=100'
const PULLS_URL =
	'https://api.github.com/repos/Rigtch/rigtch.fm/pulls?state=all&per_page=100'
const LOGIN = 'Mnigos'
const NEXT_PAGE_PATTERN = /<([^>]+)>;\s*rel="next"/u

const commitListSchema = z.array(
	z.object({
		commit: z.object({
			author: z.object({ date: z.iso.datetime({ offset: true }) }),
		}),
	})
)
const pullListSchema = z.array(
	z.object({
		user: z.object({ login: z.string() }).nullable(),
		created_at: z.iso.datetime({ offset: true }),
	})
)

/** Carries only the HTTP status, because the refresh logs are public. */
export class RigtchFmResponseError extends Error {
	override name = 'RigtchFmResponseError'

	constructor(status: number) {
		super(`HTTP ${status}`)
	}
}

async function fetchPages(
	url: string,
	token: string,
	request: typeof fetch
): Promise<Response[]> {
	const response = await request(url, {
		headers: {
			accept: 'application/vnd.github+json',
			authorization: `Bearer ${token}`,
			'x-github-api-version': '2022-11-28',
		},
	})

	if (!response.ok) throw new RigtchFmResponseError(response.status)

	const next = NEXT_PAGE_PATTERN.exec(response.headers.get('link') ?? '')?.[1]

	return next
		? [response, ...(await fetchPages(next, token, request))]
		: [response]
}

/** Requests every page and maps each straight to dates, so nothing else from the response is kept. */
async function fetchDays(
	url: string,
	token: string,
	request: typeof fetch,
	toDates: (page: unknown) => string[]
) {
	const pages = await fetchPages(url, token, request)
	const pageDates = await Promise.all(
		pages.map(async page => toDates(await page.json()))
	)
	const dates = pageDates.flat().toSorted()
	const days: Record<string, number> = {}

	for (const date of dates) days[date] = (days[date] ?? 0) + 1

	return {
		days,
		tokenExpiration:
			pages[0]?.headers.get(TOKEN_EXPIRATION_HEADER) ?? undefined,
	}
}

/** Commits by the GitHub login Mnigos on the default branch of the monorepo, counted on their author date in Europe/Warsaw. */
export async function fetchRigtchFmCommitDays(
	token: string,
	request: typeof fetch = fetch
) {
	return await fetchDays(COMMITS_URL, token, request, page =>
		commitListSchema
			.parse(page)
			.map(({ commit }) => getWarsawDate(commit.author.date))
	)
}

/** Pull requests the GitHub login Mnigos opened in the monorepo, counted on their creation date in Europe/Warsaw. The list has no author filter, so it is filtered here. */
export async function fetchRigtchFmPullDays(
	token: string,
	request: typeof fetch = fetch
) {
	return await fetchDays(PULLS_URL, token, request, page =>
		pullListSchema
			.parse(page)
			.filter(({ user }) => user?.login === LOGIN)
			.map(({ created_at }) => getWarsawDate(created_at))
	)
}

/** The frozen archive snapshot plus the daily monorepo snapshot. The repositories share no commit, so each commit counts once. */
export function loadRigtchFmCommitYears() {
	return getCommitYears([archive.days, monorepo.days])
}
