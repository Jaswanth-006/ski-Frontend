import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show } from '@/test/serve'
import { DuesPage } from './DuesPage'
import { reminderLink, whatsappNumber } from './reminder'

let role = 'super_admin'
vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ role }) }))
vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const hotel = {
  party_kind: 'customer', party_id: 'h1', name: 'Hotel', phone: '98765 43210', balance: '1500.50', days_0_30: '500.50', days_31_60: '0',
  days_61_90: '0', over_90: '1000.00', oldest: '2026-01-05', last_paid: '2026-02-03', credit_limit: '1000.00', empties: 2,
}
const dues = { as_of: '2026-12-31', rows: [hotel], balance: '1500.50', over_90: '1000.00', empties: 2 }
const statement = {
  party_kind: 'customer', party_id: 'h1', name: 'Hotel', phone: null, start: '2026-04-01', end: '2026-12-31', opening: '1000.00', opening_empties: 1,
  rows: [{ date: '2026-05-02', what: 'Bill 7', billed: '700.00', received: '199.50', balance: '1500.50', cylinders: 1, empties_back: 0, empties_owed: 2 }],
  billed: '700.00', received: '199.50', closing: '1500.50', closing_empties: 2,
}

describe('reminders', () => {
  it('only makes a link for a real phone number and a real due', () => {
    expect(whatsappNumber('098765 43210')).toBe('919876543210')
    expect(whatsappNumber('+91 98765-43210')).toBe('919876543210')
    expect(whatsappNumber('12345')).toBeNull()
    const party = { name: 'A & B', phone: '9876543210', balance: 1500.5, empties: 1, asOf: '2026-12-31' }
    const link = reminderLink(party)!
    expect(decodeURIComponent(link)).toContain('Dear A & B, as on 31-12-2026 our books show ₹1,500.50 and 1 empty cylinder pending')
    expect(link).not.toContain('A & B')
    expect(reminderLink({ ...party, balance: 0, empties: 0 })).toBeNull()
  })
})

describe('DuesPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows how old each due is and who is over the limit', async () => {
    serve({ '/dues': dues })
    show(<DuesPage />)
    expect(await screen.findByRole('link', { name: 'Hotel' })).toHaveAttribute('href', '/dues?party=customer:h1')
    expect(screen.getByText('Over limit')).toBeInTheDocument()
    expect(screen.getAllByText('1,500.50')).toHaveLength(2)
    expect(screen.getByText('03-02-2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Remind' }).getAttribute('href')).toContain('wa.me/919876543210')
  })

  it('writes a due off from the statement', async () => {
    role = 'super_admin'
    const calls = serve({ '/dues/customer/h1': statement }, 409)
    show(<DuesPage />, '/dues?party=customer:h1')
    expect(await screen.findByText('Brought forward')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Will never be paid' }))
    const save = screen.getByRole('button', { name: 'Count it as a loss' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'shop closed' } })
    fireEvent.click(save)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ party_kind: 'customer', party_id: 'h1', amount: 1500.5, note: 'shop closed' })
  })

  it('keeps bad debts to the owner', async () => {
    role = 'office_admin'
    serve({ '/dues/customer/h1': statement })
    show(<DuesPage />, '/dues?party=customer:h1')
    expect(await screen.findByText('Bill 7')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Will never be paid' })).not.toBeInTheDocument()
  })

  it('saves empties that came back without a sale', async () => {
    const calls = serve(
      {
        '/empties/owed': [], '/empties': [], '/dues': dues,
        '/customers': [{ id: 'h1', name: 'Hotel', is_active: true }], '/cylinder-types': [{ id: 't1', code: 'C19', label: '19 kg', is_active: true }],
      },
      201,
    )
    show(<DuesPage />)
    await screen.findByRole('option', { name: 'Hotel' })
    fireEvent.change(screen.getByLabelText('Who'), { target: { value: 'customer:h1' } })
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '2' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      kind: 'returned', party_kind: 'customer', party_id: 'h1', cylinder_type_id: 't1', qty: 2,
    })
  })
})
