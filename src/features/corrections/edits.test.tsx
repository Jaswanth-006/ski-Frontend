import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show } from '@/test/serve'
import { CorrectionsPage } from './CorrectionsPage'

vi.mock('@/components/app/AppShell', () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }))

const DAY = '2026-12-01'
const accounts = [{ id: 'a1', bank_name: 'SBI', account_type: 'Current', label: null, is_active: true }]
const vendors = [
  { id: 'v1', name: 'IOC', balance: '0', is_active: true },
  { id: 'v2', name: 'Pipes', balance: '0', is_active: true },
]

const save = (reason = 'typed wrong') => {
  fireEvent.change(screen.getByPlaceholderText('e.g. wrong amount typed'), { target: { value: reason } })
  fireEvent.click(screen.getByRole('button', { name: 'Save change' }))
}

describe('Edit entries', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends a changed supplier even when the amount stays', async () => {
    const entry = {
      entry_id: 'e1', kind: 'ac4', business_date: DAY, invoice_no: 'I1', payment_amount: '900', purchase_gst_amount: '0', purchase_vendor_id: 'v1',
      created_at: `${DAY}T10:00:00Z`, lines: [{ label: '14.2 kg', cylinder_type_id: 't', condition: 'full', qty: 1, cost: null }],
    }
    const calls = serve({ '/v1/stock-entries': [entry], '/v1/stock/entries': [entry], '/v1/vendors': vendors })
    show(<CorrectionsPage />, `/?tab=purchase&date=${DAY}`)
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }))
    fireEvent.change((await screen.findByRole('option', { name: /Pipes/ })).parentElement!, { target: { value: 'v2' } })
    save()
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ purchase_amount: 900, purchase_vendor_id: 'v2' })
  })

  it('asks which account a repayment changed to UPI went into', async () => {
    const entry = { id: 'b1', party_kind: 'delivery', party_name: 'Ravi', kind: 'repayment', method: 'cash', amount: '700', entry_date: DAY, created_at: `${DAY}T10:00:00Z` }
    const calls = serve({ '/v1/balance-entries': [entry], '/v1/bank-accounts': accounts })
    show(<CorrectionsPage />, `/?tab=balance&date=${DAY}`)
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }))
    fireEvent.change(screen.getByDisplayValue('Cash'), { target: { value: 'upi' } })
    await waitFor(() => expect(screen.getByLabelText('UPI went into')).toHaveValue('a1'))
    save()
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ method: 'upi', upi_account_id: 'a1' })
  })

  it('says so when the server can not be reached', async () => {
    const entry = { id: 'b1', party_kind: 'delivery', party_name: 'Ravi', kind: 'charge', amount: '700', entry_date: DAY, created_at: `${DAY}T10:00:00Z` }
    serve({ '/v1/balance-entries': [entry] })
    show(<CorrectionsPage />, `/?tab=balance&date=${DAY}`)
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }))
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network') }))
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not reach the server/)
  })
})
