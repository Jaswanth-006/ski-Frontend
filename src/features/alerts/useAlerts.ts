import { useListAlertsV1AlertsGet } from '@/api/generated/alerts/alerts'

const FIVE_MINUTES = 5 * 60_000

/** The latest check. Saving anything refreshes it, and it runs again every five minutes. */
export function useAlerts() {
  const query = useListAlertsV1AlertsGet({ query: { refetchInterval: FIVE_MINUTES } })
  const data = query.data?.status === 200 ? query.data.data : null
  const toFix = data ? data.open_critical + data.open_warning : 0
  return { query, data, toFix }
}
