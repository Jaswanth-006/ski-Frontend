import { Money } from '@/components/app/Money'
import { cn } from '@/lib/cn'
import { itemCostTotal } from './itemCost'

/** Under the ac4 lines: do the items and the GST add up to the bill? */
export function ItemCostNote({ lines, amount, gst }: { lines: { cost: string }[]; amount: number; gst: number }) {
  const items = itemCostTotal(lines)
  if (items === null) {
    return (
      <p className="text-[11.5px] text-muted">
        Copy each item&apos;s amount before GST from the bill. Then the profit on every cylinder type is exact, not shared out by selling price.
      </p>
    )
  }
  const isOff = amount > 0 && Math.abs(items + gst - amount) >= 1
  return (
    <p className={cn('num text-[12px]', isOff ? 'font-medium text-bad' : 'text-ink')}>
      Items <Money value={items} exact /> + GST <Money value={gst} exact /> = <Money value={items + gst} exact />
      {isOff ? <>. It does not match the purchase amount <Money value={amount} exact />.</> : null}
    </p>
  )
}
