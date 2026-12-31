import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show } from '@/test/serve'
import { ReturnsPage } from './ReturnsPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const saved = {
  id: 'r1', party_kind: 'customer', party_id: 'c1', party_name: 'Hotel Sea View', business_date: '2026-12-05', note_no: 'CN-1', bill_no: 'B-9',
  lines: [{ cylinder_type_id: 't1', qty: 2, amount: '3540.00', gst_amount: '540.00', empties_given: 0, label: '19 kg', gst_rate: '18' }],
  amount: '3540.00', gst_amount: '540.00', refund_method: null, bank_account_id: null, note: null, created_at: '2026-12-05T10:00:00Z',
}
const answers = {
  '/v1/returns': [saved],
  '/v1/customers': [{ id: 'c1', name: 'Hotel Sea View' }],
  '/v1/vendors': [{ id: 'v1', name: 'Gas company' }],
  '/v1/cylinder-types': [{ id: 't1', code: '19', label: '19 kg', is_active: true }],
  '/v1/accessories': [{ id: 'a1', name: 'Pipe', is_active: true }],
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('Goods Returned', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('saves what a customer brought back, off what they owe', async () => {
    const calls = serve(answers, 201)
    show(<ReturnsPage />)
    await screen.findByRole('option', { name: 'Hotel Sea View' })
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pick who')
    type('Customer', 'c1')
    type('Note number', 'CN-2')
    type('Item 1', 'cylinder:t1')
    type('Quantity 1', '1')
    type('Amount 1', '1770')
    type('Empties given 1', '1')
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      party_kind: 'customer', party_id: 'c1', note_no: 'CN-2', refund_method: null,
      lines: [{ cylinder_type_id: 't1', qty: 1, amount: 1770, empties_given: 1 }],
    })
  })

  it('sends accessories back to a supplier with the GST of their note', async () => {
    const calls = serve(answers, 201)
    show(<ReturnsPage />)
    type('What happened', 'vendor')
    await screen.findByRole('option', { name: 'Pipe' })
    type('Supplier', 'v1')
    type('Note number', 'DN-1')
    type('Item 1', 'accessory:a1')
    type('Quantity 1', '5')
    type('Amount 1', '590')
    type('GST 1', '90')
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ party_kind: 'vendor', lines: [{ accessory_id: 'a1', qty: 5, amount: 590, gst_amount: 90 }] })
  })

  it('lists returns and asks before deleting one', async () => {
    serve(answers)
    show(<ReturnsPage />)
    expect(await screen.findByText('19 kg × 2')).toBeInTheDocument()
    expect(screen.getByText('Taken off what they owe', { selector: 'span' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete return CN-1' }))
    expect(await screen.findByText('Delete this return?')).toBeInTheDocument()
  })
})
