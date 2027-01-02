import { useQueryClient, type Query } from '@tanstack/react-query'
import { CloudOff } from 'lucide-react'
import { useCallback, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'

/** Failed: no answer, or the server answered with an error (the client never throws on those). */
function hasFailed(query: Query): boolean {
  if (!query.isActive()) return false
  if (query.state.status === 'error') return true
  const status = (query.state.data as { status?: number } | undefined)?.status
  return typeof status === 'number' && status >= 400
}

/** On every page: says when figures could not be loaded, so an empty page never looks like zero. */
export function LoadProblem() {
  const client = useQueryClient()
  const cache = client.getQueryCache()
  const subscribe = useCallback((notify: () => void) => cache.subscribe(notify), [cache])
  const failed = useSyncExternalStore(subscribe, () => cache.getAll().filter(hasFailed).length)
  if (failed === 0) return null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-bad/30 bg-badbg px-4 py-3"
    >
      <CloudOff size={18} className="shrink-0 text-bad" />
      <p className="mr-auto text-[13px] text-ink">
        <b>Some figures on this page could not be loaded.</b> Don&apos;t trust empty or zero values.
        The server may be waking up, so wait a minute and try again.
      </p>
      <Button
        variant="ghost"
        className="h-9"
        onClick={() => client.refetchQueries({ type: 'active', predicate: hasFailed })}
      >
        Try again
      </Button>
    </div>
  )
}
