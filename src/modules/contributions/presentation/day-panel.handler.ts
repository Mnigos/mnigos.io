import type { APIContext } from 'astro'
import type { ContributionYear } from '../domain/contribution.types'
import { getDayPanels } from '../domain/day-panel.helper'
import { loadContributionYears } from '../infrastructure/contributions.client'
import { loadDayPanelSources } from '../infrastructure/day-panel.query'

interface DayPanelProps {
	contributionYear: ContributionYear
}

/** One file per grid year, so the home page loads a year's detail only when a day in it opens. */
export async function getStaticPaths() {
	const years = await loadContributionYears()

	return years.map(contributionYear => ({
		params: { year: String(contributionYear.year) },
		props: { contributionYear },
	}))
}

export function GET({ props }: APIContext<DayPanelProps>) {
	return Response.json(
		getDayPanels(props.contributionYear, loadDayPanelSources())
	)
}
