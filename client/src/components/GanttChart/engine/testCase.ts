/** Runs one case of a random test. A failure then says which case it was, so that it can be repeated. */
export const inCase = <T>(where: string, check: () => T): T => {
  try {
    return check()
  } catch (error) {
    if (error instanceof Error) error.message = `[${where}] ${error.message}`
    throw error
  }
}
