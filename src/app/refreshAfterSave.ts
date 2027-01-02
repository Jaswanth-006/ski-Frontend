import { MutationCache, type QueryClient } from '@tanstack/react-query'

/**
 * One entry moves many pages: dues, cash, stock, the books. After any save everything loaded
 * earlier counts as old, so the next page opened asks again. The page that saved refreshes itself.
 * A refusal (409) means the list on screen is behind the server, so that is fetched at once.
 */
export function refreshAfterSave(client: () => QueryClient): MutationCache {
  return new MutationCache({
    onSuccess: (answer) => {
      const status = (answer as { status?: number } | undefined)?.status ?? 0
      if (status >= 200 && status < 300) void client().invalidateQueries({ refetchType: 'none' })
      if (status === 409) void client().invalidateQueries()
    },
  })
}
