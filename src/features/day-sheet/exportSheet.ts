import { fetchSignedIn } from '@/api/fetcher'
import { TRY_AGAIN } from '@/lib/apiError'

/** Save the day's Excel sheet. Resolves to what went wrong, or null. */
export async function exportSheet(date: string): Promise<string | null> {
  try {
    const res = await fetchSignedIn(`/v1/day-sheet/${date}/export.xlsx`)
    if (!res.ok) return 'Could not make the Excel file. Try again.'
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = `day-sheet-${date}.xlsx`
    a.click()
    URL.revokeObjectURL(url)
    return null
  } catch {
    return TRY_AGAIN
  }
}
