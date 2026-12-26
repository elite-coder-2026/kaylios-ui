import { useEffect, useEffectEvent, useLayoutEffect, useMemo } from 'react'
import { eventDates } from '../../core/eventSpans'
import { findScheduleConflicts } from '../../core/scheduleConflicts'
import { useSettings } from '../../state/settings'
import { ConfirmDialog } from '../ConfirmDialog/ConfirmDialog'
import { EventEditor } from '../EventEditor/EventEditor'
import { EventPopover } from '../EventPopover/EventPopover'
import { ScopeDialog } from '../ScopeDialog/ScopeDialog'
import type { DetailsPanelProps, EventPanelsProps } from './EventPanels.types'

const DetailsPanel = <TMeta,>({
  occurrence,
  anchor,
  workflow,
  rules,
  events,
  resources,
  rootRef,
  renderEventDetails,
}: DetailsPanelProps<TMeta>) => {
  const { timeZone } = useSettings()
  const { source, occurrenceKey, event } = occurrence
  const conflicts = useMemo(
    () => findScheduleConflicts({ events, eventId: source.id, occurrenceKey, span: event, timeZone }),
    [events, source, occurrenceKey, event, timeZone],
  )

  // The card may not be on screen yet, or may have been replaced by one in another place.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || anchor?.isConnected) return
    const cards = [...root.querySelectorAll<HTMLElement>('[data-event]')]
    const card = cards.find(({ dataset }) => dataset.event === occurrence.key)
    // An event that is hidden behind "+N more" opens beside its day.
    const cell = root.querySelector<HTMLElement>(`[data-cell$=":${eventDates(event, timeZone).start}"]`)
    workflow.anchorDetails(card ?? cell ?? root)
  })

  if (!anchor) return null
  return (
    <EventPopover
      occurrence={occurrence}
      anchor={anchor}
      resources={resources}
      conflicts={conflicts}
      onEdit={rules.isEditable(occurrence) ? () => workflow.edit(occurrence) : null}
      onDelete={rules.isDeletable(occurrence) ? () => workflow.requestDelete(occurrence) : null}
      onClose={workflow.closeDetails}
      renderEventDetails={renderEventDetails}
    />
  )
}

/** Everything that opens on top of the views. */
export const EventPanels = <TMeta,>(props: EventPanelsProps<TMeta>) => {
  const { workflow, rules, resources, people, renderEditorFields } = props
  const { details, editor, scopeRequest, deleting } = workflow

  const isGone = details !== null && details.occurrence === null
  const closeGone = useEffectEvent(workflow.closeGoneDetails)
  useEffect(() => {
    if (isGone) closeGone()
  }, [isGone])

  return (
    <>
      {details?.occurrence && (
        <DetailsPanel key={details.occurrence.key} {...props} occurrence={details.occurrence} anchor={details.anchor} />
      )}
      {editor && (
        <EventEditor
          key={editor.id}
          event={editor.occurrence?.event ?? null}
          initial={editor.initial}
          resources={resources}
          people={people}
          limits={rules.limits}
          problem={editor.problem}
          isGone={editor.isGone}
          conflictsOf={workflow.conflictsOf}
          onSubmit={workflow.submitEditor}
          onClose={workflow.closeEditor}
          renderEditorFields={renderEditorFields}
        />
      )}
      {scopeRequest && (
        <ScopeDialog
          action={scopeRequest.action}
          title={scopeRequest.occurrence.event.title}
          canChooseOne={scopeRequest.action === 'delete' || scopeRequest.patch.recurrence === undefined}
          onChoose={workflow.chooseScope}
          onClose={workflow.closeScope}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete event?"
          message={`“${deleting.event.title}” will be deleted.`}
          confirmLabel="Delete"
          cancelLabel="Keep"
          onConfirm={workflow.confirmDelete}
          onCancel={workflow.cancelDelete}
        />
      )}
    </>
  )
}
