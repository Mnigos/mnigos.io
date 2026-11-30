import {
	CONTRIBUTION_COPY,
	DAY_PANEL_COPY as copy,
} from '../content/contribution-copy.content'
import type { DayPanelYear } from '../domain/contribution.types'
import { addDays, getDayOfYear } from '../domain/iso-date.helper'
import {
	cloneTemplate,
	getSlot,
	renderDayRows,
	toCountNodes,
} from './day-panel-render.helper'

interface YearStrip {
	year: number
	root: HTMLElement
	days: HTMLElement[]
}

interface PickedDay {
	strip: YearStrip
	index: number
}

/** TypeScript's DOM types lack the option that keeps a focus after a tap from drawing the tooltip. */
interface CellFocusOptions extends FocusOptions {
	focusVisible?: boolean
}

/** One panel moves between the strips, so the live header keeps announcing as days change. */
interface DayPanelState {
	panel: HTMLElement
	strips: YearStrip[]
	picked?: PickedDay
}

const ACTIONS = ['previous', 'next', 'close'] as const
const KEY_STEPS: Readonly<Record<string, number>> = {
	ArrowUp: -1,
	ArrowDown: 1,
	ArrowLeft: -7,
	ArrowRight: 7,
}
const years = new Map<number, Promise<DayPanelYear>>()

/** Every day cell carries the tooltip data and outside and future cells do not, so document order gives the days in order. */
function getStrip(root: HTMLElement): YearStrip {
	return {
		year: Number(root.dataset.yearStrip),
		root,
		days: [...root.querySelectorAll<HTMLElement>('[data-date]')],
	}
}

function isDayPanelYear(value: unknown): value is DayPanelYear {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function fetchYear(year: number) {
	const response = await fetch(`/contributions/${year}.json`)
	const panels: unknown = response.ok ? await response.json() : undefined

	if (!isDayPanelYear(panels)) throw new Error(`HTTP ${response.status}`)
	return panels
}

async function loadYear(year: number) {
	const request = years.get(year) ?? fetchYear(year)

	years.set(year, request)
	try {
		return await request
	} catch (error) {
		years.delete(year)
		throw error
	}
}

function getButton({ panel }: DayPanelState, action: string) {
	const button = panel.querySelector(`[data-action="${action}"]`)

	if (!(button instanceof HTMLButtonElement))
		throw new Error(`Day detail button ${action} is missing`)

	return button
}

function getNeighbour(
	{ strips }: DayPanelState,
	{ strip, index }: PickedDay,
	step: number
): PickedDay | undefined {
	const date = addDays(`${strip.year}-01-01`, index + step)
	const other = strips.find(
		({ year, days }) => year === Number(date.slice(0, 4)) && days.length > 0
	)
	const target = other
		? {
				strip: other,
				index: Math.min(getDayOfYear(date), other.days.length - 1),
			}
		: { strip, index: step > 0 ? strip.days.length - 1 : 0 }

	return target.strip === strip && target.index === index ? undefined : target
}

/** Dropping tabindex blurs the focused cell, so the tab stop it already holds stays untouched. */
function setTabStop({ root, days }: YearStrip, index: number) {
	const current = root.querySelector('[data-date][tabindex]')
	const cell = days[index]

	if (current === cell) return
	current?.removeAttribute('tabindex')
	current?.removeAttribute('role')
	current?.removeAttribute('aria-label')
	if (!cell) return

	const { date, count, split } = cell.dataset

	cell.tabIndex = 0
	cell.setAttribute('role', 'button')
	cell.setAttribute(
		'aria-label',
		[date, count, split].filter(Boolean).join(', ')
	)
}

function focusDay({ strip, index }: PickedDay, options?: CellFocusOptions) {
	setTabStop(strip, index)
	strip.days[index]?.focus(options)
}

function isPicked({ picked }: DayPanelState, { strip, index }: PickedDay) {
	return picked?.strip === strip && picked.index === index
}

async function showRows(state: DayPanelState, day: PickedDay) {
	const rows = getSlot(state.panel, 'rows')
	const date = addDays(`${day.strip.year}-01-01`, day.index)

	rows.replaceChildren()
	if (
		day.strip.days[day.index]?.dataset.count ===
		CONTRIBUTION_COPY.noContributions
	)
		return

	try {
		const panels = await loadYear(day.strip.year)
		const panel = panels[date]

		if (panel && isPicked(state, day))
			rows.replaceChildren(...renderDayRows(panel))
	} catch {
		if (isPicked(state, day)) rows.replaceChildren(cloneTemplate('note'))
	}
}

function showDay(state: DayPanelState, day: PickedDay) {
	const { panel, picked } = state
	const cell = day.strip.days[day.index]

	if (!cell) return

	const { date = '', count = '', split } = cell.dataset

	if (picked) delete picked.strip.days[picked.index]?.dataset.picked
	cell.toggleAttribute('data-picked', true)
	state.picked = day
	setTabStop(day.strip, day.index)
	if (panel.parentElement !== day.strip.root) day.strip.root.append(panel)

	panel.setAttribute('aria-label', copy.dayDetailLabel.replace('{date}', date))
	getSlot(panel, 'date').textContent = date
	getSlot(panel, 'summary').replaceChildren(
		...toCountNodes(split ? `${count}${copy.countSeparator}${split}` : count)
	)
	getButton(state, 'previous').disabled = !getNeighbour(state, day, -1)
	getButton(state, 'next').disabled = !getNeighbour(state, day, 1)
	void showRows(state, day)
}

function close(state: DayPanelState) {
	const { picked, panel } = state

	if (!picked) return

	delete picked.strip.days[picked.index]?.dataset.picked
	panel.remove()
	state.picked = undefined
	focusDay(picked)
}

/** Moving the panel to another strip drops its focus, so the pressed button takes it back, or close when it is now disabled. */
function onPanelClick(state: DayPanelState, event: MouseEvent) {
	const button =
		event.target instanceof Element ? event.target.closest('button') : null
	const action = ACTIONS.find(name => name === button?.dataset.action)

	if (!button || !action || !state.picked) return
	if (action === 'close') {
		close(state)
		return
	}

	const neighbour = getNeighbour(
		state,
		state.picked,
		action === 'next' ? 1 : -1
	)

	if (neighbour) showDay(state, neighbour)
	;(button.disabled ? getButton(state, 'close') : button).focus()
}

/** A tap cannot hit a 5px cell, so a click anywhere on the strip picks the day nearest to the pointer. */
function onStripClick(
	state: DayPanelState,
	strip: YearStrip,
	event: MouseEvent
) {
	if (!(event.target instanceof Node) || state.panel.contains(event.target))
		return

	const nearest = strip.days.reduce(
		(best, cell, index) => {
			const { left, top, width, height } = cell.getBoundingClientRect()
			const distance =
				(left + width / 2 - event.clientX) ** 2 +
				(top + height / 2 - event.clientY) ** 2

			return distance < best.distance ? { index, distance } : best
		},
		{ index: -1, distance: Infinity }
	)

	if (nearest.index < 0) return

	const day = { strip, index: nearest.index }

	showDay(state, day)
	focusDay(day, { preventScroll: true, focusVisible: false })
}

function onStripKeyDown(
	state: DayPanelState,
	strip: YearStrip,
	event: KeyboardEvent
) {
	if (event.key === 'Escape' && state.picked) {
		event.preventDefault()
		close(state)
		return
	}

	const index =
		event.target instanceof HTMLElement ? strip.days.indexOf(event.target) : -1
	const step = KEY_STEPS[event.key]

	if (index < 0) return
	if (event.key === 'Enter' || event.key === ' ') {
		event.preventDefault()
		showDay(state, { strip, index })
		return
	}
	if (event.key === 'Home' || event.key === 'End') {
		event.preventDefault()
		focusDay({ strip, index: event.key === 'Home' ? 0 : strip.days.length - 1 })
		return
	}
	if (step === undefined) return

	event.preventDefault()
	focusDay(getNeighbour(state, { strip, index }, step) ?? { strip, index })
}

export function initDayPanel() {
	const state: DayPanelState = {
		panel: cloneTemplate('panel'),
		strips: [
			...document.querySelectorAll<HTMLElement>('[data-year-strip]'),
		].map(root => getStrip(root)),
	}

	state.panel.addEventListener('click', event => onPanelClick(state, event))
	for (const strip of state.strips) {
		const { root, year, days } = strip

		if (days.length > 0) {
			root.setAttribute('role', 'group')
			root.setAttribute(
				'aria-label',
				copy.gridLabel.replace('{year}', String(year))
			)
			for (const weeks of root.querySelectorAll('[data-weeks]'))
				weeks.classList.add('cursor-pointer')
			setTabStop(strip, days.length - 1)
			root.addEventListener('click', event => onStripClick(state, strip, event))
			root.addEventListener('keydown', event =>
				onStripKeyDown(state, strip, event)
			)
		}
	}
}
