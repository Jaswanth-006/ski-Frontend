import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show, type Call } from '@/test/serve'
import { ChequesPage } from './ChequesPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const cheque = {
  id: 'c1', direction: 'received', cheque_no: '000123', cheque_date: '2026-12-01', entry_date: '2026-12-01', amount: '1500.00',
  party_kind: 'customer', party_id: 'k1', party_name: 'Hotel Annam', drawn_on: 'SBI', bank_account_id: null, bank_account_name: null,
  note: null, status: 'pending', deposited_on: null, settled_on: null, reason: null, valid_until: '2099-03-01',
}
const bank = { id: 'b1', bank_name: 'HDFC', account_type: 'current', label: null, is_active: true, balance: '0' }
const sent = (calls: Call[]) => calls.filter((c) => c.method === 'POST')

function open(list: unknown[], status = 200) {
  const calls = serve({ '/v1/cheques': list, '/v1/bank-accounts': [bank], '/v1/customers': [{ id: 'k1', name: 'Hotel Annam' }] }, status)
  show(<ChequesPage />)
  return calls
}

describe('ChequesPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('puts a received cheque in the bank', async () => {
    const calls = open([cheque])
    fireEvent.click(await screen.findByRole('button', { name: 'Put in bank' }))
    expect(screen.getAllByRole('button', { name: 'Save' }).at(-1)).toBeDisabled()
    await waitFor(() => expect(screen.getByLabelText('Put into')).toHaveTextContent('HDFC'))
    fireEvent.change(screen.getByLabelText('Put into'), { target: { value: 'b1' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1) as HTMLElement)
    await waitFor(() => expect(sent(calls)[0]?.url).toContain('/v1/cheques/c1/move'))
    expect(sent(calls)[0].body).toMatchObject({ status: 'deposited', bank_account_id: 'b1' })
  })

  it('asks why when a cleared cheque bounces, and can undo', async () => {
    const calls = open([{ ...cheque, status: 'cleared', settled_on: '2026-12-05' }])
    fireEvent.click(await screen.findByRole('button', { name: 'Bounced after all' }))
    expect(screen.getAllByRole('button', { name: 'Save' }).at(-1)).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'wrong cheque' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1) as HTMLElement)
    await waitFor(() => expect(sent(calls)[0]?.url).toContain('/v1/cheques/c1/undo'))
  })

  it('checks a new cheque before sending it', async () => {
    const calls = open([], 201)
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveTextContent('Hotel Annam'))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'k1' } })
    fireEvent.change(screen.getByLabelText('Cheque number'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('6-digit')
    fireEvent.change(screen.getByLabelText('Cheque number'), { target: { value: '000123' } })
    fireEvent.change(screen.getByLabelText('Amount ₹'), { target: { value: '1500' } })
    fireEvent.change(screen.getByLabelText('Bank on the cheque'), { target: { value: 'SBI' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(calls)).toHaveLength(1))
    expect(sent(calls)[0].body).toMatchObject({ direction: 'received', party_kind: 'customer', party_id: 'k1', cheque_no: '000123', amount: 1500 })
  })
})
