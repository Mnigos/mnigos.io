import { execFileSync } from 'node:child_process'
import { MISSING_KEY_NOTICE, runSync } from './linear-priority'
import { REPOSITORY } from './linear-priority.policy'

vi.mock('node:child_process', () => ({
	execFileSync: vi.fn(() => {
		throw new Error('Unexpected gh command')
	}),
}))

const fetchLinear = vi.fn(() => {
	throw new Error('Unexpected Linear request')
})

beforeEach(() => {
	vi.clearAllMocks()
	vi.stubGlobal('fetch', fetchLinear)
})

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

test('rejects an unsupported repository before calling gh or Linear', async () => {
	await expect(
		runSync({
			GITHUB_REPOSITORY: 'someone/other-repo',
			LINEAR_API_KEY: 'test-key',
		})
	).rejects.toThrow('Unsupported repository someone/other-repo')
	expect(execFileSync).not.toHaveBeenCalled()
	expect(fetchLinear).not.toHaveBeenCalled()
})

test.each([undefined, ''])(
	'returns successfully with a notice when the Linear key is %j',
	async apiKey => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {})

		expect(
			await runSync({ GITHUB_REPOSITORY: REPOSITORY, LINEAR_API_KEY: apiKey })
		).toBeUndefined()
		expect(info).toHaveBeenCalledExactlyOnceWith(
			`::notice::${MISSING_KEY_NOTICE}`
		)
		expect(execFileSync).not.toHaveBeenCalled()
		expect(fetchLinear).not.toHaveBeenCalled()
	}
)
