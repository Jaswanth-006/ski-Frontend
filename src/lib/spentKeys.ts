/**
 * Keys of entries the server says it saved before they were changed. The form holding such a key
 * takes a new one, or every later press would be refused too.
 */
const spent = new Set<string>()
const SAVED_BEFORE = 'This entry was already saved'

export const isSpent = (key: string) => spent.has(key)

export function noteAnswer(key: string | null, status: number, data: unknown): void {
  const detail = (data as { detail?: unknown } | null | undefined)?.detail
  if (key && status === 409 && typeof detail === 'string' && detail.startsWith(SAVED_BEFORE)) spent.add(key)
}
