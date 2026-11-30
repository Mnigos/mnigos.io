import { describe, expect, it, vi } from 'vitest'
import { loadDayPanelSources } from './day-panel.query'

vi.mock('./day-details-2021.snapshot.json', () => ({
	default: { repositories: {}, days: {} },
}))
vi.mock('./day-details-2022.snapshot.json', () => ({
	default: { repositories: {}, days: {} },
}))
vi.mock('./day-details-2023.snapshot.json', () => ({
	default: { repositories: {}, days: {} },
}))
vi.mock('./day-details-2024.snapshot.json', () => ({
	default: {
		repositories: { alpha: 'fixture/alpha' },
		days: {
			'2024-12-31': {
				alpha: {
					counts: [0, 1, 0, 0, 0],
					pullRequests: [[7, 'Previous year']],
					commits: [],
				},
			},
		},
	},
}))
vi.mock('./day-details-2025.snapshot.json', () => ({
	default: {
		repositories: { beta: 'fixture/beta' },
		days: {
			'2025-01-01': {
				beta: {
					counts: [1, 0, 0, 0, 0],
					pullRequests: [],
					commits: [['b'.repeat(40), 'Current year']],
				},
			},
		},
	},
}))
vi.mock('./day-details-2026.snapshot.json', () => ({
	default: { repositories: {}, days: {} },
}))
vi.mock('./gitlab-events.snapshot.json', () => ({
	default: { days: { '2025-01-01': [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
}))
vi.mock('./rigtch-fm-archive-commits.snapshot.json', () => ({
	default: { days: { '2025-01-01': 2 } },
}))
vi.mock('./rigtch-fm-commits.snapshot.json', () => ({
	default: { days: { '2025-01-01': 3 } },
}))
vi.mock('./rigtch-fm-archive-pulls.snapshot.json', () => ({
	default: { days: { '2025-01-01': 5 } },
}))
vi.mock('./rigtch-fm-pulls.snapshot.json', () => ({
	default: { days: { '2025-01-01': 7 } },
}))

describe('loadDayPanelSources', () => {
	it('combines public detail across years and keeps each of the four rigtch maps in its own count source', () => {
		expect(loadDayPanelSources()).toStrictEqual({
			names: { alpha: 'fixture/alpha', beta: 'fixture/beta' },
			days: {
				'2024-12-31': {
					alpha: {
						counts: [0, 1, 0, 0, 0],
						pullRequests: [[7, 'Previous year']],
						commits: [],
					},
				},
				'2025-01-01': {
					beta: {
						counts: [1, 0, 0, 0, 0],
						pullRequests: [],
						commits: [['b'.repeat(40), 'Current year']],
					},
				},
			},
			gitLabDays: { '2025-01-01': [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
			rigtchFmCommits: [{ '2025-01-01': 2 }, { '2025-01-01': 3 }],
			rigtchFmPulls: [{ '2025-01-01': 5 }, { '2025-01-01': 7 }],
		})
	})
})
