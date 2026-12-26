import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { isRightToLeft } from '../../../EventCalendar/hooks/isRightToLeft'
import { useNow } from '../../../EventCalendar/hooks/useNow'
import { DAY_MS } from '../../engine/instant.ts'
import type { ScheduledTask } from '../../engine/rollup.ts'
import type { TaskId } from '../../engine/types.ts'
import { paneOffset } from '../../hooks/paneOffset'
import { useBarEdit } from '../../hooks/useBarEdit'
import type { BarGrip } from '../../hooks/useBarEdit'
import { useElementWidth } from '../../hooks/useElementWidth'
import { useLinkDraw } from '../../hooks/useLinkDraw'
import { useTimelineView } from '../../hooks/useTimelineView'
import { scrollToRow, useVirtualRows } from '../../hooks/useVirtualRows'
import { describeConflict, nameOf } from '../../state/describe'
import { changeLink, removeLink } from '../../state/linkCommands'
import { createPreviewStore } from '../../state/previewStore'
import { shownRows } from '../../state/tree'
import type { BarSide } from '../../timeline/linkRouting'
import { ROW_HEIGHT } from '../../timeline/metrics'
import { nextZoom } from '../../timeline/timeScale'
import { scrollbarFor, shadesIn, windowAt } from '../../timeline/viewport'
import { DependencyLayer } from '../DependencyLayer/DependencyLayer'
import { LinkEditor } from '../LinkEditor/LinkEditor'
import { TimelineHeader } from '../TimelineHeader/TimelineHeader'
import { Tooltip } from '../Tooltip/Tooltip'
import { BarDetails } from './BarDetails'
import { BarRow } from './BarRow'
import { EditTooltip } from './EditTooltip'
import { LinkTooltip } from './LinkTooltip'
import * as S from './Timeline.styles'
import type { TimelineProps } from './Timeline.types'

/** Wheel movement for one zoom level. A notch of a mouse wheel is more, a pinch comes in small parts. */
const ZOOM_DISTANCE = 50
const LINE_HEIGHT = 20
/** Time to move the pointer from a bar onto its tooltip. */
const TOOLTIP_DELAY = 150
const EMPTY_DAYS = 30

const barAt = (target: EventTarget): TaskId | undefined =>
  target instanceof Element ? target.closest<HTMLElement>('[data-bar]')?.dataset.bar : undefined

const gripAt = (target: EventTarget): BarGrip => {
  const grip = target instanceof Element ? target.closest<HTMLElement>('[data-grip]')?.dataset.grip : undefined
  return grip === 'end' || grip === 'progress' ? grip : 'move'
}

const linkSideAt = (target: EventTarget): BarSide | null => {
  const side = target instanceof Element ? target.closest<HTMLElement>('[data-link]')?.dataset.link : undefined
  return side === 'start' || side === 'end' ? side : null
}

export const Timeline = ({
  rows,
  data,
  schedule,
  calendar,
  dayMinutes,
  extent,
  fallbackStart,
  scroller,
  zoom,
  onZoom,
  showToday,
  showCriticalPath,
  showBaselines,
  renderBarContent,
  renderTooltip,
  selected,
  onSelect,
  activeId,
  onActivate,
  canEdit,
  onPreview,
  onEdit,
  onOpen,
  onRefuse,
  announce,
  ref,
}: TimelineProps) => {
  // State instead of refs, because effects need the elements.
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const [body, setBody] = useState<HTMLDivElement | null>(null)
  const [tooltipAnchor, setTooltipAnchor] = useState<HTMLDivElement | null>(null)
  const scrollbarRef = useRef<HTMLDivElement>(null)
  const paneWidth = useElementWidth(root)
  const now = useNow()
  const shown = extent ?? { from: fallbackStart, to: fallbackStart + EMPTY_DAYS * DAY_MS }
  const { scale, x, scrollTo, zoomAround, showDate, showSpan, fit } = useTimelineView(zoom, onZoom, shown, paneWidth)

  const { from: windowFrom, width: windowWidth } = windowAt(x, paneWidth)
  const window = useMemo(() => ({ from: windowFrom, width: windowWidth }), [windowFrom, windowWidth])
  const shades = useMemo(() => (calendar ? shadesIn(calendar, scale, window) : []), [calendar, scale, window])
  const trackLeft = window.from - x

  // Only the scrollbar scrolls. Its last known position tells the user's scrolling from the chart's own.
  const scrollbar = scrollbarFor(scale, paneWidth)
  const lastScroll = useRef(0)
  const wanted = scrollbar.toScroll(x)
  useLayoutEffect(() => {
    const element = scrollbarRef.current
    if (!element || Math.abs(wanted - lastScroll.current) <= 1) return
    lastScroll.current = wanted
    element.scrollLeft = isRightToLeft(element) ? -wanted : wanted
  }, [wanted, scrollbar.width])
  const handleScroll = (element: HTMLElement): void => {
    const position = Math.abs(element.scrollLeft)
    if (Math.abs(position - lastScroll.current) <= 1) return
    lastScroll.current = position
    scrollTo(scrollbar.toX(position))
  }

  const wheelDistance = useRef(0)
  const handleWheel = useEffectEvent((event: WheelEvent) => {
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE_HEIGHT
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      const delta = event.deltaY * unit
      if (delta * wheelDistance.current < 0) wheelDistance.current = 0
      wheelDistance.current += delta
      if (!root || Math.abs(wheelDistance.current) < ZOOM_DISTANCE) return
      const next = nextZoom(zoom, wheelDistance.current > 0 ? 1 : -1)
      wheelDistance.current = 0
      if (next) zoomAround(next, paneOffset(root, event.clientX))
    } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && scrollbarRef.current) {
      // Otherwise the browser may go back a page.
      event.preventDefault()
      scrollbarRef.current.scrollLeft += event.deltaX * unit
    }
  })
  useEffect(() => {
    if (!root) return
    const listener = (event: WheelEvent): void => handleWheel(event)
    // React listens passively, which would let the browser zoom the page.
    root.addEventListener('wheel', listener, { passive: false })
    return () => root.removeEventListener('wheel', listener)
  }, [root])

  const [preview] = useState(createPreviewStore)
  const { isEditing, startDrag, startKeys } = useBarEdit({
    data,
    schedule,
    calendar,
    canEdit,
    root,
    scrollbarRef,
    scale,
    x,
    paneWidth,
    preview,
    onPreview,
    onEdit,
    onRefuse,
    onShow: showDate,
    announce,
  })

  const { draft, startDraw } = useLinkDraw({
    rows,
    data,
    schedule,
    canEdit,
    root,
    body,
    scroller,
    scrollbarRef,
    scale,
    x,
    onPreview,
    onEdit,
    onRefuse,
    announce,
  })
  const isBusy = isEditing || draft !== null

  const entryOf = (id: TaskId): ScheduledTask | undefined => schedule?.tasks.get(id)
  const range = useVirtualRows(scroller, rows.length)
  const rendered = rows.slice(range.first, range.end).map((row, at) => ({ row, index: range.first + at }))
  // The active bar keeps the focus, also when it is scrolled away.
  const activeIndex = rows.findIndex(({ task }) => task.id === activeId)
  const activeRow = rows[activeIndex]
  if (activeRow && (activeIndex < range.first || activeIndex >= range.end)) rendered.push({ row: activeRow, index: activeIndex })
  const bars = rendered.flatMap(({ row: { task }, index }) => {
    const entry = entryOf(task.id)
    if (!entry) return []
    const conflicts = entry.conflicts.map((conflict) => describeConflict(conflict, data, dayMinutes)).join(' ')
    return [{ task, entry, index, conflicts }]
  })
  const tabStop = (bars.find(({ task }) => task.id === activeId) ?? bars[0])?.task.id

  /** Null when at least a part of the bar is in view. */
  const sideOf = ({ start, end }: ScheduledTask): 'before' | 'after' | null =>
    scale.toX(end) < x ? 'before' : scale.toX(start) > x + paneWidth ? 'after' : null
  const showEntry = ({ start, end }: ScheduledTask): void => showSpan({ from: start, to: end })

  useImperativeHandle(ref, () => ({
    showTask: (id) => {
      const entry = entryOf(id)
      if (entry) showEntry(entry)
    },
    showDate,
    fit: () => {
      if (extent) fit(extent)
    },
  }))

  const [tooltipId, setTooltipId] = useState<TaskId | null>(null)
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined)
  const openTooltip = (id: TaskId): void => {
    clearTimeout(closing.current)
    setTooltipId(id)
  }
  const closeTooltip = (): void => {
    clearTimeout(closing.current)
    closing.current = setTimeout(() => setTooltipId(null), TOOLTIP_DELAY)
  }
  useEffect(() => () => clearTimeout(closing.current), [])
  const tooltipBar = bars.find(({ task }) => task.id === tooltipId)
  const tooltipSpan = (() => {
    if (!tooltipBar || sideOf(tooltipBar.entry) !== null) return null
    // Beside the visible part, because a long bar may start far away.
    const from = Math.max(scale.toX(tooltipBar.entry.start), x)
    const to = Math.min(scale.toX(tooltipBar.entry.end), x + paneWidth)
    return { left: from - window.from, width: Math.max(0, to - from) }
  })()

  /** The bar that gets the focus after the next render, when it exists. */
  const [focusRequest, setFocusRequest] = useState<{ id: TaskId } | null>(null)
  const findBar = (id: TaskId | undefined): HTMLElement | undefined =>
    [...(root?.querySelectorAll<HTMLElement>('[data-bar]') ?? [])].find((bar) => bar.dataset.bar === id)
  useEffect(() => {
    if (!focusRequest) return
    const index = rows.findIndex(({ task }) => task.id === focusRequest.id)
    if (scroller && index !== -1) scrollToRow(scroller, index)
    findBar(focusRequest.id)?.focus({ preventScroll: true })
    // Only a new request moves the focus, and everything it needs belongs to the same render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  /** The link whose editor is open, and where it was clicked. */
  const [opened, setOpened] = useState<{ id: string; instant: number; top: number } | null>(null)
  const [linkAnchor, setLinkAnchor] = useState<HTMLDivElement | null>(null)
  const openedLink = canEdit && opened ? data.dependencies.find(({ id }) => id === opened.id) : undefined
  // Otherwise it would open again when an undo brings the link back.
  if (opened && !openedLink) setOpened(null)
  const closeEditor = (): void => {
    setOpened(null)
    // The editor takes the focus with it when it goes. The bar at the end of the link gets it.
    if (openedLink && document.activeElement?.closest('[role="dialog"]')) {
      const row = shownRows(data.tasks, rows).get(openedLink.toId)
      const id = row === undefined ? undefined : rows[row]?.task.id
      if (id !== undefined) setFocusRequest({ id })
    }
  }

  // The focused bar may have been deleted or closed. The focus must not fall back to the page.
  const hadFocus = useRef(false)
  useEffect(() => {
    if (hadFocus.current && document.activeElement === document.body) findBar(tabStop)?.focus({ preventScroll: true })
  })

  const toggle = (id: TaskId): void => onSelect(selected.has(id) ? [...selected].filter((other) => other !== id) : [...selected, id])

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && tooltipId !== null) {
      setTooltipId(null)
      return
    }
    const id = barAt(event.target)
    if (id === undefined || event.altKey) return
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const step = event.key === 'ArrowUp' ? -1 : 1
      let index = rows.findIndex(({ task }) => task.id === id) + step
      // Summaries without tasks have no bar.
      while (rows[index] && !entryOf(rows[index]?.task.id ?? '')) index += step
      const next = rows[index]?.task.id
      if (next !== undefined) {
        onActivate(next)
        setFocusRequest({ id: next })
      }
    } else if (startKeys(id, event)) setTooltipId(null)
    else if (event.key === 'Enter' && event.shiftKey) onOpen(id)
    else if (event.key === 'Enter') onSelect([id])
    else if (event.key === ' ') toggle(id)
    else return
    event.preventDefault()
  }

  const handleClick = (event: MouseEvent): void => {
    const id = barAt(event.target)
    if (id === undefined) return
    onActivate(id)
    if (event.ctrlKey || event.metaKey) toggle(id)
    else onSelect([id])
  }

  const isPressed = useRef(false)
  const todayX = scale.toX(now) - window.from
  return (
    <S.Root
      ref={setRoot}
      role="group"
      aria-label="Timeline"
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onDoubleClick={(event) => {
        const id = barAt(event.target)
        if (id !== undefined) onOpen(id)
      }}
      onPointerDown={(event) => {
        isPressed.current = true
        const id = barAt(event.target)
        const side = linkSideAt(event.target)
        if (id === undefined) return
        if (side) startDraw({ id, side }, event)
        else startDrag(id, gripAt(event.target), event)
      }}
      onPointerUp={() => {
        isPressed.current = false
      }}
      onPointerCancel={() => {
        isPressed.current = false
      }}
      onPointerOver={(event) => {
        const id = barAt(event.target)
        if (id !== undefined) openTooltip(id)
        else if (event.target instanceof Element && event.target.closest('[role="tooltip"]')) clearTimeout(closing.current)
        else closeTooltip()
      }}
      onPointerLeave={() => {
        isPressed.current = false
        closeTooltip()
      }}
      onFocus={(event) => {
        const id = barAt(event.target)
        const entry = id === undefined ? undefined : entryOf(id)
        if (id === undefined || !entry) return
        hadFocus.current = true
        onActivate(id)
        openTooltip(id)
        // A press must not move what is under the pointer.
        if (!isPressed.current && sideOf(entry) !== null) showEntry(entry)
      }}
      onBlur={() => {
        hadFocus.current = false
        closeTooltip()
      }}
    >
      <TimelineHeader scale={scale} window={window} x={x} />
      <S.Body ref={setBody} data-drawing={draft !== null} $height={rows.length * ROW_HEIGHT}>
        <S.Track $left={trackLeft}>
          {shades.map(({ left, width }) => (
            <S.Shade key={left} data-shade $left={left} $width={width} />
          ))}
        </S.Track>
        {rendered.map(({ row: { task }, index }) => (
          <S.Stripe key={task.id} $top={index * ROW_HEIGHT} $isSelected={selected.has(task.id)} />
        ))}
        <S.Track $left={trackLeft}>
          {schedule && (
            <DependencyLayer
              rows={rows}
              tasks={data.tasks}
              dependencies={data.dependencies}
              schedule={schedule}
              preview={preview}
              scale={scale}
              window={window}
              first={range.first}
              end={range.end}
              canEdit={canEdit}
              openId={openedLink?.id ?? null}
              draft={draft}
              onOpen={(id, { clientX, clientY }) => {
                if (!root || !body) return
                setOpened({ id, instant: scale.toInstant(x + paneOffset(root, clientX)), top: clientY - body.getBoundingClientRect().top })
              }}
            />
          )}
          {bars.map(({ task, entry, index, conflicts }) => (
            <BarRow
              key={task.id}
              task={task}
              entry={entry}
              index={index}
              scale={scale}
              window={window}
              conflicts={conflicts}
              isSelected={selected.has(task.id)}
              isTabStop={task.id === tabStop}
              canEdit={canEdit}
              preview={preview}
              showCriticalPath={showCriticalPath}
              showBaselines={showBaselines}
              renderBarContent={renderBarContent}
            />
          ))}
          {showToday && todayX >= 0 && todayX <= window.width && <S.Today role="img" aria-label="Today" $left={todayX} />}
          {isEditing && (
            <EditTooltip preview={preview} rows={rows} schedule={schedule} scale={scale} window={window} x={x} paneWidth={paneWidth} />
          )}
          {draft && <LinkTooltip draft={draft} data={data} window={window} />}
          {opened && openedLink && <S.LinkAnchor ref={setLinkAnchor} $left={scale.toX(opened.instant) - window.from} $top={opened.top} />}
          {!isBusy && tooltipBar && tooltipSpan && (
            <S.TooltipAnchor
              ref={setTooltipAnchor}
              $left={tooltipSpan.left}
              $width={tooltipSpan.width}
              $top={tooltipBar.index * ROW_HEIGHT}
            />
          )}
        </S.Track>
        {bars.map(({ task, entry, index }) => {
          const side = sideOf(entry)
          return (
            side && (
              <S.EdgeMarker
                key={task.id}
                type="button"
                // The keyboard gets there through the bars, which scroll into view when they get the focus.
                tabIndex={-1}
                aria-label={`Show ${task.name}, which is ${side === 'before' ? 'earlier' : 'later'}`}
                data-side={side}
                onClick={() => showEntry(entry)}
                $top={index * ROW_HEIGHT}
                $side={side}
              />
            )
          )
        })}
      </S.Body>
      <S.Scrollbar
        ref={scrollbarRef}
        // The bars and the toolbar reach every date.
        tabIndex={-1}
        role="presentation"
        data-scrollbar
        onScroll={(event) => handleScroll(event.currentTarget)}
      >
        <S.ScrollbarContent $width={scrollbar.width} />
      </S.Scrollbar>
      {opened && openedLink && linkAnchor && (
        <LinkEditor
          key={`${opened.id} ${opened.instant} ${opened.top}`}
          anchor={linkAnchor}
          fromName={nameOf(data, openedLink.fromId)}
          toName={nameOf(data, openedLink.toId)}
          type={openedLink.type}
          lagMinutes={openedLink.lagMinutes}
          dayMinutes={dayMinutes}
          onSave={(type, lagMinutes) => {
            const outcome = onEdit(changeLink(openedLink.id, type, lagMinutes))
            return outcome.ok ? null : outcome.reason
          }}
          onDelete={() => {
            const outcome = onEdit(removeLink(openedLink.id))
            if (!outcome.ok) onRefuse(outcome.reason)
            closeEditor()
          }}
          onClose={closeEditor}
        />
      )}
      {!isBusy && tooltipBar && tooltipSpan && tooltipAnchor && (
        <Tooltip
          // Finds its place again after the bar moved.
          key={`${tooltipBar.task.id} ${tooltipSpan.left} ${trackLeft}`}
          anchor={tooltipAnchor}
        >
          {renderTooltip ? (
            renderTooltip({ task: tooltipBar.task, schedule: tooltipBar.entry })
          ) : (
            <BarDetails {...tooltipBar} dayMinutes={dayMinutes} />
          )}
        </Tooltip>
      )}
    </S.Root>
  )
}
