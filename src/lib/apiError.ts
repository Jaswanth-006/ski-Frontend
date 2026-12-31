/** What to say when the request never got an answer (no internet, server asleep). */
export const NO_ANSWER =
  'Could not reach the server. Check the internet and press save again. It will not be saved twice.'

/** The server's `detail` message when it is plain text, otherwise a fallback. */
export function detailOf(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null | undefined)?.detail
  return typeof detail === 'string' ? detail : fallback
}
