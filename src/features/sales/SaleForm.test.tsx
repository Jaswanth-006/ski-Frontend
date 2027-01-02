import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { serve, show } from '@/test/serve'
import { SalesEntryPage } from './SalesEntryPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))

const price = { cylinder_type_id: 't14', code: '14.2kg', label: '14.2 kg', unit_price: '1000', effective_date: '2026-11-01' }
const line = { cylinder_type_id: 't14', code: '14.2kg', label: '14.2 kg', qty: 5, empty_qty: 4, damaged_qty: 1, unit_price: '1000', other_sales_per_unit: '0', line_total: '5000' }
const sale = (lines: unknown[]) => ({
  id: 's1', status: 'approved', invoice_no: '77', business_date: '2026-12-01', party_kind: 'customer', party_name: 'Hotel',
  customer_id: 'c1', delivery_id: null, lines, denominations: [{ note_value: 500, note_count: 10 }], upi_total: '0', online_total: '0', expenses: [],
})
const answers = (lines: unknown[] = [line]) => ({
  '/v1/sales/s1': sale(lines),
  '/v1/prices': [price],
  '/v1/customers': [{ id: 'c1', name: 'Hotel' }],
  '/v1/users': [{ id: 'd1', name: 'Ravi', role: 'delivery', is_active: true }],
  '/v1/expense-items': [{ id: 'fuel', name: 'Fuel', is_active: true }],
})

describe('Editing a sale', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lets the empties follow a corrected quantity', async () => {
    const calls = serve(answers(), 201)
    show(<SalesEntryPage />, '/sales/new?edit=s1')
    fireEvent.change(await screen.findByLabelText('14.2 kg quantity'), { target: { value: '3' } })
    fireEvent.change(screen.getByPlaceholderText('e.g. wrong quantity'), { target: { value: 'typed wrong' } })
    for (const input of screen.getAllByDisplayValue('10')) fireEvent.change(input, { target: { value: '6' } })
    fireEvent.click(await screen.findByRole('button', { name: /Save changes/ }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    const sent = calls.find((c) => c.method === 'POST')?.body as { sale: { lines: unknown[] } }
    expect(sent.sale.lines).toEqual([{ cylinder_type_id: 't14', qty: 3, empty_qty: 2, damaged_qty: 1 }])
  })

  it('does not drop a cylinder that has no price any more', async () => {
    serve(answers([line, { ...line, cylinder_type_id: 'old', label: '5 kg' }]))
    show(<SalesEntryPage />, '/sales/new?edit=s1')
    expect(await screen.findByText(/5 kg has no price on this date/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Save changes/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Take it out' }))
    expect(screen.queryByText(/has no price/)).not.toBeInTheDocument()
  })

  it('opens an empty form when leaving the edit for a new sale', async () => {
    serve(answers())
    show(
      <>
        <Link to="/sales/new">New one</Link>
        <SalesEntryPage />
      </>,
      '/sales/new?edit=s1',
    )
    expect(await screen.findByDisplayValue('77')).toBeInTheDocument()
    fireEvent.click(screen.getByText('New one'))
    expect(screen.getByRole('heading', { name: 'Sales Entry' })).toBeInTheDocument()
    expect(screen.queryByDisplayValue('77')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('14.2 kg quantity')).not.toBeInTheDocument()
  })
})
