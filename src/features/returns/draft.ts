import type { ReturnLineIn } from '@/api/generated/model'

/** One item as it is being typed; `item` is `cylinder:<id>` or `accessory:<id>`. */
export interface DraftLine {
  item: string
  qty: string
  amount: string
  gst: string
  empties: string
}

export const EMPTY_LINE: DraftLine = { item: '', qty: '', amount: '', gst: '', empties: '' }

export const lineProblem = (line: DraftLine): string | null => {
  if (!line.item) return 'Pick the item.'
  if (!(Number.isInteger(Number(line.qty)) && Number(line.qty) > 0)) return 'Enter how many came back.'
  if (!(Number(line.amount) > 0)) return 'Enter the amount they were billed at.'
  if (Number(line.gst) >= Number(line.amount)) return 'The GST must be less than the amount.'
  if (Number(line.empties) > Number(line.qty)) return 'More empties given back than cylinders returned.'
  return null
}

/** GST is typed only for a supplier (from their note), empties only for a customer. */
export const toLineIn = (line: DraftLine, isCustomer: boolean): ReturnLineIn => {
  const [kind, id] = line.item.split(':')
  return {
    ...(kind === 'cylinder' ? { cylinder_type_id: id } : { accessory_id: id }),
    qty: Number(line.qty),
    amount: Number(line.amount),
    ...(isCustomer ? { empties_given: Number(line.empties) } : { gst_amount: Number(line.gst) }),
  }
}
