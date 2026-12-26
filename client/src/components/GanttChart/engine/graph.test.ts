import { describe, expect, it } from 'vitest'
import { createRandom } from '../../EventCalendar/core/testRandom'
import { buildGraph, sortGraph } from './graph.ts'
import { inCase } from './testCase.ts'
import { link, workTask } from './testTasks.ts'
import type { Dependency } from './types.ts'

const sort = (ids: string[], dependencies: Dependency[]) =>
  sortGraph(buildGraph({ tasks: ids.map((id) => workTask(id, 60)), dependencies }))

describe('sortGraph', () => {
  it('handles an empty project and a single task', () => {
    expect(sort([], [])).toEqual({ ok: true, order: [] })
    expect(sort(['A'], [])).toEqual({ ok: true, order: [0] })
  })

  it('puts tasks after the ones they depend on', () => {
    expect(sort(['C', 'B', 'A'], [link('A', 'B'), link('B', 'C')])).toEqual({ ok: true, order: [2, 1, 0] })
  })

  it('names exactly the tasks in a cycle, in order', () => {
    // "in" leads into the cycle and "out" follows it. Neither is part of it.
    const result = sort(
      ['out', 'in', 'A', 'B', 'C'],
      [link('in', 'A'), link('A', 'B'), link('B', 'C'), link('C', 'A'), link('C', 'out')],
    )
    expect(result.ok).toBe(false)
    const cycle = result.ok ? [] : result.cycle
    expect([...cycle].sort()).toEqual(['A', 'B', 'C'])
    expect(`${cycle.join('')}${cycle.join('')}`).toContain('ABC')
  })

  it('finds a cycle of two, whatever the dependency types', () => {
    const result = sort(['A', 'B'], [link('A', 'B', 'SS'), link('B', 'A', 'FF')])
    expect(result.ok ? [] : [...result.cycle].sort()).toEqual(['A', 'B'])
  })

  it('survives a chain of 50,000 tasks', () => {
    const ids = Array.from({ length: 50_000 }, (_, index) => String(index))
    const chain = ids.slice(1).map((id, index) => link(String(index), id))
    expect(sort(ids, chain).ok).toBe(true)
    const closed = sort(ids, [...chain, link('49999', '0')])
    expect(closed.ok ? 0 : closed.cycle.length).toBe(50_000)
  })

  it('is right about random graphs', () => {
    const random = createRandom(7)
    let cycles = 0
    for (let round = 0; round < 300; round += 1) {
      inCase(`seed 7, round ${round}`, () => {
        const ids = Array.from({ length: 2 + random(8) }, (_, index) => String(index))
        const pairs = new Set(Array.from({ length: random(12) }, () => `${random(ids.length)} ${random(ids.length)}`))
        const dependencies = [...pairs].flatMap((pair) => {
          const [from = '', to = ''] = pair.split(' ')
          return from === to ? [] : [link(from, to)]
        })
        const result = sort(ids, dependencies)
        if (result.ok) {
          expect([...result.order].sort((a, b) => a - b)).toEqual(ids.map(Number))
          for (const { fromId, toId } of dependencies) {
            expect(result.order.indexOf(Number(fromId))).toBeLessThan(result.order.indexOf(Number(toId)))
          }
        } else {
          cycles += 1
          const { cycle } = result
          expect(new Set(cycle).size).toBe(cycle.length)
          cycle.forEach((id, index) => expect(pairs).toContain(`${id} ${cycle[(index + 1) % cycle.length]}`))
        }
      })
    }
    expect(cycles).toBeGreaterThan(50)
    expect(cycles).toBeLessThan(250)
  })
})
