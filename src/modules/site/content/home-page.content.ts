import { LISTENERS } from '../../profile/content/product.content'
import { PROFILE } from '../../profile/content/profile.content'
import { formatFactValue } from '../../profile/domain/profile-format.helper'

export const HOME_PAGE = {
	title: `${PROFILE.name} · mnigos`,
	description: `Lead Product Engineer at Ludus AI. I build and run rigtch.fm alone, Spotify stats for ${formatFactValue(LISTENERS.value)} listeners.`,
	contributions: {
		label:
			'GitHub and GitLab contributions by year, with the job I held at the time',
		less: 'Less',
		more: 'More',
		note: 'GitHub and GitLab contributions per day, same scale for every year',
	},
	openSource: { heading: 'Open source' },
	blog: { heading: 'Blog', allPosts: 'All posts' },
} as const
