import { useId } from 'react'
import { useTheme } from 'styled-components'
import * as S from './EventEditor.styles'
import type { FieldGroupProps } from './EventEditor.types'

export const ColorField = ({ values: { color }, onChange }: FieldGroupProps) => {
  const name = useId()
  const palette = Object.entries(useTheme().eventCalendar.eventColors)
  const isCustom = color !== undefined && !palette.some(([, value]) => value === color)
  const options: [string, string | undefined][] = [
    ['Default', undefined],
    ...(isCustom ? [['Current', color] as [string, string]] : []),
    ...palette.map(([label, value]): [string, string] => [label.charAt(0).toUpperCase() + label.slice(1), value]),
  ]
  return (
    <S.Fieldset>
      <S.Legend>Color</S.Legend>
      <S.Row>
        {options.map(([label, value]) => (
          <S.Choice key={label}>
            <input type="radio" name={name} checked={value === color} onChange={() => onChange({ color: value })} />
            <S.Swatch aria-hidden="true" $color={value} />
            {label}
          </S.Choice>
        ))}
      </S.Row>
    </S.Fieldset>
  )
}
