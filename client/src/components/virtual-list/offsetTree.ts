/** Row heights in a Fenwick tree. Updates and both lookups are O(log n), and building is O(n). */
export class OffsetTree {
  readonly size: number
  private readonly heights: Float64Array
  private readonly sums: Float64Array
  private readonly topBit: number

  constructor(heights: Float64Array) {
    this.size = heights.length
    this.heights = heights.slice()
    this.sums = new Float64Array(this.size + 1)
    this.topBit = this.size === 0 ? 0 : 2 ** Math.floor(Math.log2(this.size))
    for (let node = 1; node <= this.size; node += 1) {
      this.sums[node] = (this.sums[node] ?? 0) + (heights[node - 1] ?? 0)
      const parent = node + (node & -node)
      if (parent <= this.size) this.sums[parent] = (this.sums[parent] ?? 0) + (this.sums[node] ?? 0)
    }
  }

  get total(): number {
    return this.offsetOf(this.size)
  }

  heightOf(index: number): number {
    return this.heights[index] ?? 0
  }

  setHeight(index: number, height: number): void {
    if (index < 0 || index >= this.size) return
    const change = height - this.heightOf(index)
    this.heights[index] = height
    for (let node = index + 1; node <= this.size; node += node & -node) {
      this.sums[node] = (this.sums[node] ?? 0) + change
    }
  }

  /** The combined height of every row before `index`. */
  offsetOf(index: number): number {
    let sum = 0
    for (let node = Math.min(index, this.size); node > 0; node -= node & -node) {
      sum += this.sums[node] ?? 0
    }
    return sum
  }

  /** The row covering an offset, clamped to the list. Zero-height rows cover nothing. */
  findIndex(offset: number): number {
    let node = 0
    let remaining = offset
    for (let step = this.topBit; step >= 1; step /= 2) {
      const next = node + step
      const sum = this.sums[next] ?? 0
      if (next <= this.size && sum <= remaining) {
        node = next
        remaining -= sum
      }
    }
    return Math.max(0, Math.min(node, this.size - 1))
  }
}
