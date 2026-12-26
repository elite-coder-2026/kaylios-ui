import { act, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createAxisDay, createTimeAxis } from '../../core/timeAxis'
import { CHICAGO, timedSpan } from '../../core/testEvents'
import { createDragStore, DragContext } from '../../state/dragStore'
import type { DragPreview } from '../../state/dragStore'
import { renderWithSettings } from '../renderWithSettings'
import { LanePreview } from './LanePreview'
import { TimePreview } from './TimePreview'

const dates = ['2026-01-15', '2026-01-16']
const timed: DragPreview = {
  mode: 'pointer',
  occurrence: null,
  span: timedSpan('2026-01-15 06:00', '2026-01-15 12:00'),
  dates: { start: '2026-01-15', end: '2026-01-16' },
  resourceId: 'r1',
  resourceIds: ['r1'],
  problem: null,
}

it('draws the event at its new place, in its own column only', () => {
  const store = createDragStore()
  const axis = createTimeAxis({ dates, timeZone: CHICAGO, dayStart: 0, dayEnd: 1440 })
  renderWithSettings(
    <DragContext value={store}>
      <div data-testid="lanes">
        <LanePreview dates={dates} column={0} showsTimed={false} resourceId="r1" />
      </div>
      {['r1', 'r2'].map((id) => (
        <div key={id} data-testid={id}>
          <TimePreview day={createAxisDay(axis, '2026-01-15', CHICAGO)} resourceId={id} axis={axis} />
        </div>
      ))}
    </DragContext>,
  )
  expect(screen.queryByTestId('drag-preview')).toBeNull()

  act(() => store.set(timed))
  const preview = screen.getByTestId('drag-preview')
  expect(screen.getByTestId('r1').contains(preview)).toBe(true)
  expect(preview.parentElement?.style).toMatchObject({ top: '25%', height: '25%' })

  act(() => store.set({ ...timed, problem: 'Overlaps with Lunch.' }))
  expect(screen.getByTestId('drag-preview').textContent).toContain('Overlaps with Lunch.')

  const span = { kind: 'allDay', startDate: '2026-01-15', endDate: '2026-01-17' } as const
  act(() => store.set({ ...timed, span, dates: { start: '2026-01-15', end: '2026-01-17' } }))
  expect(screen.getByTestId('lanes').contains(screen.getByTestId('drag-preview'))).toBe(true)
  expect(screen.getByTestId('drag-preview').parentElement?.style.width).toBe('200%')
})
