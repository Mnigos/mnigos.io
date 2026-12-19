import { z } from 'zod'

const labelSchema = z.object({ name: z.string() })
export const pullSchema = z.object({
	number: z.number(),
	head: z.object({
		ref: z.string(),
		repo: z.object({ full_name: z.string() }).nullish(),
	}),
	labels: z.array(labelSchema),
})
export type OpenPull = z.infer<typeof pullSchema>
export const pullPagesSchema = z.array(z.array(pullSchema))
export const pullRequestEventSchema = z.object({ pull_request: pullSchema })

/** The GraphQL answer: `data` on success, `errors` when Linear refused the query or the key. */
export const ticketPrioritiesSchema = z.object({
	data: z
		.object({
			issues: z.object({
				nodes: z.array(z.object({ number: z.number(), priority: z.number() })),
			}),
		})
		.optional(),
	errors: z.array(z.object({ message: z.string() })).optional(),
})
