import { DAY_PANEL_COPY as copy } from '../content/contribution-copy.content'
import type {
	DayPanel,
	DayPanelCommit,
	DayPanelPullRequest,
	DayPanelRepository,
} from '../domain/contribution.types'
import type { RepositoryDayCounts } from '../domain/day-detail.schemas'
import { fillTemplate } from '../domain/day-tooltip.helper'

/** A count with its singular and plural template. */
type Count = readonly [number, string, string]

interface ItemGroup {
	template: string
	items: HTMLElement[]
}

/** A fresh copy of the day panel template with this name; throws when the page lacks it. */
export function cloneTemplate(name: string) {
	const element = document
		.querySelector<HTMLTemplateElement>(`[data-day-template="${name}"]`)
		?.content.firstElementChild?.cloneNode(true)

	if (!(element instanceof HTMLElement))
		throw new Error(`Day detail template ${name} is missing`)

	return element
}

/** The element marked with this slot name; throws when the template lacks it. */
export function getSlot(element: Element, name: string) {
	const slot = element.querySelector<HTMLElement>(`[data-slot="${name}"]`)

	if (!slot) throw new Error(`Day detail slot ${name} is missing`)

	return slot
}

/** Numbers in bold and the rest as text nodes, so nothing passes through innerHTML. */
export function toCountNodes(text: string) {
	return text.split(/([\d,]+)/u).map((part, index) => {
		if (index % 2 === 0) return part

		const number = document.createElement('b')

		number.className = 'numeric font-semibold text-ink'
		number.textContent = part
		return number
	})
}

function formatCounts(counts: readonly Count[]) {
	return counts
		.filter(([count]) => count > 0)
		.map(([count, one, many]) =>
			fillTemplate(count === 1 ? one : many, { n: count })
		)
		.join(copy.countSeparator)
}

function formatRepositoryCounts([
	commits,
	pullRequests,
	reviews,
	issues,
	created,
]: RepositoryDayCounts) {
	return formatCounts([
		[pullRequests, copy.pullRequestsOne, copy.pullRequestsMany],
		[commits, copy.commitsOne, copy.commitsMany],
		[reviews, copy.reviewsOne, copy.reviewsMany],
		[issues, copy.issuesOne, copy.issuesMany],
		[created, copy.repositoriesCreatedOne, copy.repositoriesCreatedMany],
	])
}

function renderLine(template: string, counts: string) {
	const line = cloneTemplate(template)

	getSlot(line, 'counts').replaceChildren(...toCountNodes(counts))
	return line
}

function renderCommit(repository: string, [oid, headline]: DayPanelCommit) {
	const commit = cloneTemplate('commit')

	commit.setAttribute('href', `https://github.com/${repository}/commit/${oid}`)
	getSlot(commit, 'sha').textContent = oid.slice(0, 7)
	getSlot(commit, 'headline').textContent = headline
	return commit
}

function renderPullRequest(
	repository: string,
	{ number, title, opened, commits }: DayPanelPullRequest
) {
	const pullRequest = cloneTemplate('pull-request')

	getSlot(pullRequest, 'link').setAttribute(
		'href',
		`https://github.com/${repository}/pull/${number}`
	)
	getSlot(pullRequest, 'number').textContent = `#${number}`
	getSlot(pullRequest, 'title').textContent = title ?? ''
	getSlot(pullRequest, 'opened').textContent = opened
		? copy.openedOn.replace('{date}', opened)
		: ''
	getSlot(pullRequest, 'commits').append(
		...commits.map(commit => renderCommit(repository, commit))
	)
	return pullRequest
}

/** A repository with pull requests or commits expands; one with only reviews or issues is a plain line. */
function renderRepository({
	name,
	counts,
	pullRequests,
	otherDayPullRequests,
	commits,
}: DayPanelRepository) {
	const groups: ItemGroup[] = [
		{
			template: 'group-opened',
			items: pullRequests.map(item => renderPullRequest(name, item)),
		},
		{
			template: 'group-other-day',
			items: otherDayPullRequests.map(item => renderPullRequest(name, item)),
		},
		{
			template: 'group-loose',
			items: commits.map(commit => renderCommit(name, commit)),
		},
	].filter(({ items }) => items.length > 0)
	const row = renderLine(
		groups.length > 0 ? 'repository' : 'repository-line',
		formatRepositoryCounts(counts)
	)

	getSlot(row, 'name').textContent = name
	if (groups.length > 0)
		getSlot(row, 'items').append(
			...groups.flatMap(({ template, items }) => [
				cloneTemplate(template),
				...items,
			])
		)
	return row
}

function renderGitLab(kinds: Readonly<Record<string, number>>) {
	const counts = Object.entries(copy.gitLabKinds).flatMap(
		([kind, { one, many }]): Count[] => {
			const count = kinds[kind] ?? 0

			return count > 0 ? [[count, one, many]] : []
		}
	)
	const total = counts.reduce((sum, [count]) => sum + count, 0)
	const line = renderLine(
		'gitlab',
		formatCounts([[total, copy.detailTotalOne, copy.detailTotalMany]])
	)

	getSlot(line, 'items').append(
		...counts.map(count => {
			const item = document.createElement('li')

			item.append(...toCountNodes(formatCounts([count])))
			return item
		})
	)
	return line
}

/** The day panel rows in display order: repositories, rigtch.fm, other private work, the split note and GitLab. */
export function renderDayRows({
	repositories,
	rigtchFm,
	otherPrivate,
	splitUnavailable,
	gitLab,
}: DayPanel) {
	return [
		...repositories.map(repository => renderRepository(repository)),
		...(rigtchFm
			? [
					renderLine(
						'rigtch',
						formatCounts([
							[
								rigtchFm.pullRequests,
								copy.pullRequestsOne,
								copy.pullRequestsMany,
							],
							[rigtchFm.commits, copy.commitsOne, copy.commitsMany],
						])
					),
				]
			: []),
		...(otherPrivate
			? [
					renderLine(
						'private',
						formatCounts([
							[otherPrivate, copy.detailTotalOne, copy.detailTotalMany],
						])
					),
				]
			: []),
		...(splitUnavailable ? [cloneTemplate('note')] : []),
		...(gitLab ? [renderGitLab(gitLab)] : []),
	]
}
