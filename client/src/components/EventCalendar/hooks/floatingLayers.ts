/** The popovers that are open, from the bottom up. */
let layers: readonly HTMLElement[] = []

export const addLayer = (element: HTMLElement): (() => void) => {
  layers = [...layers, element]
  return () => {
    layers = layers.filter((layer) => layer !== element)
  }
}

/** Whether something is in a popover that was opened on top of this one. */
export const isInLayerAbove = (element: HTMLElement | null, target: EventTarget | null): boolean =>
  target instanceof Node &&
  element !== null &&
  layers.slice(layers.indexOf(element) + 1).some((layer) => layer.contains(target))
