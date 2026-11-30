import { z } from 'zod'

const countSchema = z.number().int().nonnegative()
const numberSchema = z.number().int().positive()
const oidSchema = z.string().regex(/^[\da-f]{40}$/u)

/** Commits, pull requests, reviews, issues and repositories created, as GitHub's calendar counts them. */
const countsSchema = z.tuple([
	countSchema,
	countSchema,
	countSchema,
	countSchema,
	countSchema,
])
export type RepositoryDayCounts = z.infer<typeof countsSchema>

/** Number and title of a pull request opened that day. */
const pullRequestSchema = z.tuple([numberSchema, z.string()])
export type OpenedPullRequest = z.infer<typeof pullRequestSchema>

/** Full oid, first line of the message and, when it is in the same public repository, the linked pull request number. */
const commitSchema = z.union([
	z.tuple([oidSchema, z.string()]),
	z.tuple([oidSchema, z.string(), numberSchema]),
])
export type DayCommit = z.infer<typeof commitSchema>

const repositoryDaySchema = z.object({
	counts: countsSchema,
	pullRequests: z.array(pullRequestSchema),
	commits: z.array(commitSchema),
})
export type RepositoryDay = z.infer<typeof repositoryDaySchema>

const repositoryDaysSchema = z.record(
	z.iso.date(),
	z.record(z.string(), repositoryDaySchema)
)
/** Public work by Europe/Warsaw date, then by repository node id. */
export type RepositoryDays = z.infer<typeof repositoryDaysSchema>

/** One year of public day detail: `repositories` maps each node id in `days` to its current `owner/name`. */
export const dayDetailYearSchema = z.object({
	repositories: z.record(z.string(), z.string().regex(/^[\w.-]+\/[\w.-]+$/u)),
	days: repositoryDaysSchema,
})
export type DayDetailYear = z.infer<typeof dayDetailYearSchema>
