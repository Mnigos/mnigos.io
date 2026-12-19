import {
	createLabelIdempotently,
	ensureRepositoryLabels,
	getMissingLabels,
	type GhApi,
} from './github-labels'

const repository = 'owner/project'
const label = {
	name: 'Medium Priority',
	color: '949CEB',
	description: 'Medium priority ticket',
} as const
const existingLabel = {
	name: 'Low Priority',
	color: 'C9CDF5',
	description: 'Low priority ticket',
} as const
const createLabelArgs = [
	'repos/owner/project/labels',
	'--method',
	'POST',
	'--raw-field',
	'name=Medium Priority',
	'--raw-field',
	'color=949CEB',
	'--raw-field',
	'description=Medium priority ticket',
] as const
const readLabelArgs = ['repos/owner/project/labels/Medium%20Priority'] as const

describe('createLabelIdempotently', () => {
	test.each([
		[
			'HTTP 422 in the error message',
			new Error('gh: Validation Failed (HTTP 422)'),
		],
		[
			'already_exists in stderr',
			Object.assign(new Error('gh api failed'), {
				stderr: 'gh: Label already_exists',
			}),
		],
	])(
		're-reads the label after %s and succeeds when it exists',
		(_scenario, error) => {
			const api = vi
				.fn<GhApi>()
				.mockImplementationOnce(() => {
					throw error
				})
				.mockReturnValueOnce(JSON.stringify(label))

			expect(() =>
				createLabelIdempotently(repository, label, api)
			).not.toThrow()
			expect(api.mock.calls).toStrictEqual([[createLabelArgs], [readLabelArgs]])
		}
	)

	test('throws when the label is still missing after HTTP 422', () => {
		const missing = new Error('gh: Not Found (HTTP 404)')
		const api = vi
			.fn<GhApi>()
			.mockImplementationOnce(() => {
				throw new Error('gh: Validation Failed (HTTP 422)')
			})
			.mockImplementationOnce(() => {
				throw missing
			})

		expect(() => createLabelIdempotently(repository, label, api)).toThrow(
			missing
		)
		expect(api.mock.calls).toStrictEqual([[createLabelArgs], [readLabelArgs]])
	})

	test('propagates a non-422 error without re-reading the label', () => {
		const forbidden = new Error('gh: Forbidden (HTTP 403)')
		const api = vi.fn<GhApi>(() => {
			throw forbidden
		})

		expect(() => createLabelIdempotently(repository, label, api)).toThrow(
			forbidden
		)
		expect(api).toHaveBeenCalledExactlyOnceWith(createLabelArgs)
	})
})

describe('ensureRepositoryLabels', () => {
	test('lists labels with pagination and creates each missing name once', () => {
		const api = vi
			.fn<GhApi>()
			.mockReturnValueOnce(`bug\n${existingLabel.name}\n`)
			.mockReturnValueOnce(JSON.stringify(label))

		ensureRepositoryLabels(repository, [existingLabel, label, label], api)

		expect(api.mock.calls).toStrictEqual([
			[
				[
					'repos/owner/project/labels?per_page=100',
					'--paginate',
					'--jq',
					'.[].name',
				],
			],
			[createLabelArgs],
		])
	})

	test('skips GitHub when no labels are wanted', () => {
		const api = vi.fn<GhApi>()

		ensureRepositoryLabels(repository, [], api)

		expect(api).not.toHaveBeenCalled()
	})
})

describe('getMissingLabels', () => {
	test('keeps wanted order, skips existing names and returns duplicate names once', () => {
		const existingNames = ['bug']
		const wanted = [
			existingLabel,
			label,
			existingLabel,
			{ ...label, name: 'bug' },
		]

		expect(getMissingLabels(wanted, existingNames)).toStrictEqual([
			existingLabel,
			label,
		])
	})
})
