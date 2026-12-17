// Shared with the popup without pulling in batch generation or formatting.
export function generateV4() {
  try {
    return crypto.randomUUID()
  } catch {
    return undefined
  }
}
