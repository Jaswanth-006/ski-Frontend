/** What to say when the request never got an answer (no internet, server asleep). */
export const NO_ANSWER =
  'Could not reach the server. Check the internet and press save again. It will not be saved twice.'

/** The same for changes that can't be entered twice: edits, switches, downloads. */
export const TRY_AGAIN = 'Could not reach the server. Check the internet and try again.'

/** The server's `detail` message when it is written for people, otherwise a fallback. */
export function detailOf(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null | undefined)?.detail
  if (typeof detail === 'string') return detail
  // One field was refused: our own checks explain why after this prefix.
  const msg = Array.isArray(detail) ? (detail[0] as { msg?: unknown } | undefined)?.msg : null
  const own = 'Value error, '
  return typeof msg === 'string' && msg.startsWith(own) ? msg.slice(own.length) : fallback
}
