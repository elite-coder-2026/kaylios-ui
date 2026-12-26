/** A repeatable source of whole numbers from 0 up to `limit`, for tests that compare many cases. */
export const createRandom = (seed: number): ((limit: number) => number) => {
  let state = seed
  return (limit) => {
    state = (state * 48_271) % 2_147_483_647
    return state % limit
  }
}
