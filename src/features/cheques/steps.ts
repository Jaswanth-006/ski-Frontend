import type { ChequeMoveStatus, ChequeOut } from '@/api/generated/model'

export interface Step {
  status: ChequeMoveStatus
  label: string
}

/** What can happen next to a cheque; the server refuses anything else. */
export function nextSteps(c: Pick<ChequeOut, 'direction' | 'status'>): Step[] {
  const cancel: Step = { status: 'cancelled', label: c.direction === 'received' ? 'Handed back' : 'Cancel' }
  const settle: Step[] = [
    { status: 'cleared', label: 'Cleared' },
    { status: 'bounced', label: 'Bounced' },
  ]
  if (c.status === 'pending') {
    return c.direction === 'received' ? [{ status: 'deposited', label: 'Put in bank' }, cancel] : [...settle, cancel]
  }
  if (c.status === 'deposited') return [...settle, cancel]
  if (c.status === 'cleared') return [{ status: 'bounced', label: 'Bounced after all' }]
  return []
}

export function statusText(c: Pick<ChequeOut, 'direction' | 'status'>): string {
  if (c.status === 'pending') return c.direction === 'received' ? 'In the office' : 'Not cleared yet'
  return { deposited: 'In the bank, not cleared', cleared: 'Cleared', bounced: 'Bounced', cancelled: 'Cancelled' }[c.status]
}

export const day = (iso: string) => iso.split('-').reverse().join('-')
export const isOpen = (c: Pick<ChequeOut, 'status'>) => c.status === 'pending' || c.status === 'deposited'
