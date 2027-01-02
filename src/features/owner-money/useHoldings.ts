import { useListHoldingsV1HoldingsGet } from '@/api/generated/holdings/holdings'
import type { HoldingOut } from '@/api/generated/model'

/** The vehicles, loans or deposits money can still move for; asked for only when needed. */
export function useHoldings(kind: HoldingOut['kind'] | undefined): HoldingOut[] {
  const query = useListHoldingsV1HoldingsGet({ query: { enabled: !!kind } })
  const all = query.data?.status === 200 ? query.data.data : []
  return all.filter((h) => h.kind === kind && !h.closed_on)
}
