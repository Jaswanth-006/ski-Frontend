import type { MoneyMovementCreateKind, MoneyMovementOut } from '@/api/generated/model'

interface Kind {
  key: MoneyMovementCreateKind
  label: string
  /** What it does, shown under the form. */
  hint: string
  isIn: boolean
  isStaff?: boolean
}

export const KINDS: Kind[] = [
  { key: 'owner_out', label: 'Owner took money out', hint: "Goes against the owner's share. It is not an expense, so profit stays the same.", isIn: false },
  { key: 'owner_in', label: 'Owner put money in', hint: "Adds to the owner's share. It is not income.", isIn: true },
  { key: 'salary', label: 'Salary', hint: 'Enter the full salary. What you cut for an advance is taken off what you pay now.', isIn: false, isStaff: true },
  { key: 'advance', label: 'Advance to staff', hint: 'Money the person owes back. It is not an expense until it is cut from a salary.', isIn: false, isStaff: true },
  { key: 'advance_back', label: 'Advance paid back', hint: 'The person returned part of an advance.', isIn: true, isStaff: true },
  { key: 'other_income', label: 'Other income', hint: 'Bank interest, commission or incentives. It adds to profit.', isIn: true },
  { key: 'gst_paid', label: 'GST paid', hint: 'Tax paid to the government. It lowers the GST you owe. It is not an expense.', isIn: false },
  { key: 'opening_cash', label: 'Starting cash in the box', hint: 'Once only: what was in the box on the day you began using the app.', isIn: true },
]

export const kindOf = (key: string): Kind | undefined => KINDS.find((k) => k.key === key)

/** What actually came in (+) or went out (−): a salary less the advance cut from it. */
export function moved(m: Pick<MoneyMovementOut, 'kind' | 'amount' | 'advance_cut'>): number {
  const paid = Number(m.amount) - Number(m.advance_cut)
  return kindOf(m.kind)?.isIn ? paid : -paid
}
