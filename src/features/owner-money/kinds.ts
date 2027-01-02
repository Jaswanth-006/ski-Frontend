import type { HoldingOut, MoneyMovementCreateKind, MoneyMovementOut } from '@/api/generated/model'

interface Kind {
  key: MoneyMovementCreateKind
  label: string
  /** What it does, shown under the form. */
  hint: string
  isIn: boolean
  isStaff?: boolean
  /** The money is for one of these, picked by name. */
  holding?: HoldingOut['kind']
}

export const KINDS: Kind[] = [
  { key: 'owner_out', label: 'Owner took money out', hint: "Goes against the owner's share. It is not an expense, so profit stays the same.", isIn: false },
  { key: 'owner_in', label: 'Owner put money in', hint: "Adds to the owner's share. It is not income.", isIn: true },
  { key: 'salary', label: 'Salary', hint: 'Enter the full salary. What you cut for an advance is taken off what you pay now.', isIn: false, isStaff: true },
  { key: 'advance', label: 'Advance to staff', hint: 'Money the person owes back. It is not an expense until it is cut from a salary.', isIn: false, isStaff: true },
  { key: 'advance_back', label: 'Advance paid back', hint: 'The person returned part of an advance.', isIn: true, isStaff: true },
  { key: 'other_income', label: 'Other income', hint: 'Bank interest, commission or incentives. It adds to profit.', isIn: true },
  { key: 'gst_paid', label: 'GST paid', hint: 'Tax paid to the government. It lowers the GST you owe. It is not an expense.', isIn: false },
  { key: 'asset_buy', label: 'Bought a vehicle or equipment', hint: 'You still own what you paid for, so it is not an expense. Its value goes down every year.', isIn: false, holding: 'asset' },
  { key: 'asset_sold', label: 'Sold a vehicle or equipment', hint: 'After this, close it on the vehicles page: the profit or loss is worked out there.', isIn: true, holding: 'asset' },
  { key: 'loan_in', label: 'Loan received', hint: 'Money you must pay back. It is not income.', isIn: true, holding: 'loan' },
  { key: 'loan_paid', label: 'Loan instalment paid', hint: 'Only the interest inside it is an expense. The rest lowers the loan.', isIn: false, holding: 'loan' },
  { key: 'deposit_given', label: 'Deposit given', hint: 'Money kept with someone else, such as the gas company or a landlord. It is not an expense.', isIn: false, holding: 'deposit' },
  { key: 'deposit_back', label: 'Deposit came back', hint: 'It is not income: it was your money.', isIn: true, holding: 'deposit' },
  { key: 'opening_cash', label: 'Starting cash in the box', hint: 'Once only: what was in the box on the day you began using the app.', isIn: true },
]

export const HOLDING_NAME: Record<HoldingOut['kind'], string> = {
  asset: 'Vehicle or equipment',
  loan: 'Loan',
  deposit: 'Deposit',
}

/** A refund is made by the Goods Returned page, so it is not offered in the form. */
export const labelOf = (kind: string) => (kind === 'refund' ? 'Money given back for returned goods' : (kindOf(kind)?.label ?? kind))

export const kindOf = (key: string): Kind | undefined => KINDS.find((k) => k.key === key)

/** What actually came in (+) or went out (−): a salary less the advance cut from it. */
export function moved(m: Pick<MoneyMovementOut, 'kind' | 'amount' | 'advance_cut'>): number {
  const paid = Number(m.amount) - Number(m.advance_cut)
  return kindOf(m.kind)?.isIn ? paid : -paid
}
