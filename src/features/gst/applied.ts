import type { GstApplied } from '@/api/generated/model'

export const day = (iso: string) => iso.split('-').reverse().join('-')

/** What saving did to the sales already entered. */
export function appliedText(a: GstApplied): string {
  const changed =
    a.sales_changed === 0 ? 'Saved. No sale already entered had to change.'
    : `Saved. GST was worked out again for ${a.sales_changed} ${a.sales_changed === 1 ? 'sale' : 'sales'}.`
  if (a.sales_on_closed_days === 0) return changed
  const days = a.closed_days.slice(0, 3).map(day).join(', ')
  const more = a.closed_days.length > 3 ? ` and ${a.closed_days.length - 3} more days` : ''
  return `${changed} ${a.sales_on_closed_days} on closed days stayed as they were (${days}${more}). Open those days and save again to include them.`
}
