import * as S from './LinkHandles.styles'

/**
 * Where a link can be drawn from, at both ends of a bar. The timeline handles the drag, and finds the
 * side by `data-link`. The keyboard sets links in the task list.
 */
export const LinkHandles = () => (
  <>
    <S.Handle data-link="start" $side="start" />
    <S.Handle data-link="end" $side="end" />
  </>
)
