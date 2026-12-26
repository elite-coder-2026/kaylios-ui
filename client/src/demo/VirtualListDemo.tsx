import { useRef, useState } from 'react'
import styled from 'styled-components'
import { Button, tokens } from '../components/shared/styles'
import { VirtualList } from '../components/virtual-list'
import type { VirtualListHandle } from '../components/virtual-list'

const Page = styled.main`
  ${tokens}
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  padding: 1rem;
  text-align: start;
`

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
`

const IndexInput = styled.input`
  width: 7rem;
  height: 2.25rem;
  padding: 0 0.5rem;
  border: 1px solid var(--kui-border-strong);
  border-radius: 8px;
  background: var(--kui-surface);
  color: var(--kui-text);
  font-size: 1rem;
`

const Entry = styled.div`
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--kui-border);
`

interface Message {
  id: number
  text: string
}

const createMessage = (id: number): Message => ({
  id,
  text: 'Rows wrap to different heights. '.repeat(1 + (Math.abs(id * 7) % 9)),
})

const createMessages = (from: number, count: number): readonly Message[] =>
  Array.from({ length: count }, (_, offset) => createMessage(from + offset))

export const VirtualListDemo = () => {
  const listRef = useRef<VirtualListHandle>(null)
  const [messages, setMessages] = useState(() => createMessages(0, 100_000))
  const [target, setTarget] = useState('50000')

  const prepend = () => setMessages([...createMessages((messages[0]?.id ?? 0) - 10, 10), ...messages])
  const append = () => setMessages([...messages, ...createMessages((messages.at(-1)?.id ?? -1) + 1, 10)])
  const removeVisible = () => {
    const start = listRef.current?.getVisibleRange()?.start ?? 0
    setMessages(messages.toSpliced(start, 1))
  }

  return (
    <Page>
      <Toolbar>
        <Button type="button" onClick={prepend}>Prepend 10</Button>
        <Button type="button" onClick={append}>Append 10</Button>
        <Button type="button" onClick={removeVisible}>Remove first visible</Button>
        <IndexInput
          aria-label="Row index"
          inputMode="numeric"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
        />
        <Button
          type="button"
          onClick={() => listRef.current?.scrollToIndex(Number(target), { align: 'start' })}
        >
          Scroll to index
        </Button>
      </Toolbar>
      <VirtualList
        ref={listRef}
        label="Messages"
        items={messages}
        getKey={(message) => message.id}
        estimateHeight={64}
        height={520}
        stickToBottom={false}
        renderItem={(message, index) => (
          <Entry>
            <strong>Row {index}</strong> (id {message.id}) {message.text}
          </Entry>
        )}
      />
    </Page>
  )
}
