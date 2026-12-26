const simplify = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()

/**
 * The option that typed text leads to, searching on from the active one and wrapping around.
 * Repeating one letter moves through the options that begin with it.
 */
export const findTypeaheadMatch = (labels: readonly string[], typed: string, activeIndex: number): number | null => {
  const text = simplify(typed)
  const [first = ''] = text
  const isRepeated = text.length > 1 && text === first.repeat(text.length)
  const query = isRepeated ? first : text
  // More letters refine the current match. A single letter asks for the next one.
  const offset = query.length > 1 ? 0 : 1
  for (let step = 0; step < labels.length; step += 1) {
    const index = (Math.max(activeIndex, -1) + offset + step + labels.length) % labels.length
    if (simplify(labels[index] ?? '').startsWith(query)) return index
  }
  return null
}
