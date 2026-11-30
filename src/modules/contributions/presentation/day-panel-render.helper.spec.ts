import { afterEach, describe, expect, it, vi } from 'vitest'
import { toCountNodes } from './day-panel-render.helper'

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('toCountNodes', () => {
	it('makes grouped counts bold and keeps the separator as plain text', () => {
		const createElement = vi.fn(() => ({ className: '', textContent: '' }))
		vi.stubGlobal('document', { createElement })
		const nodes = toCountNodes('1,234 commits · 2 reviews')

		expect(nodes).toStrictEqual([
			'',
			expect.objectContaining({ textContent: '1,234' }),
			' commits · ',
			expect.objectContaining({ textContent: '2' }),
			' reviews',
		])
		expect(createElement.mock.calls).toStrictEqual([['b'], ['b']])
	})

	it('keeps markup as plain strings and assigns numbers through textContent', () => {
		const createElement = vi.fn(() => ({ className: '', textContent: '' }))
		vi.stubGlobal('document', { createElement })
		const nodes = toCountNodes('<img src=x onerror=alert(1)>')

		expect(nodes).toStrictEqual([
			'<img src=x onerror=alert(',
			expect.objectContaining({ textContent: '1' }),
			')>',
		])
		expect(createElement.mock.calls).toStrictEqual([['b']])
		expect(createElement.mock.results[0].value).not.toHaveProperty('innerHTML')
	})

	it('needs no element creation for text without a count', () => {
		const createElement = vi.fn()
		vi.stubGlobal('document', { createElement })

		expect(toCountNodes('No contributions')).toStrictEqual(['No contributions'])
		expect(createElement).not.toHaveBeenCalled()
	})
})
