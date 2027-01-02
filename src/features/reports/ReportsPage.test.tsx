import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { ReportsPage } from './ReportsPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))

const base = { cylinder_type_id: 't14', code: '14.2kg', label: '14.2 kg Domestic', other: 0 }
const stock = [
  { ...base, condition: 'full', opening: 276, received: 450, issue: 300, closing: 426 },
  { ...base, condition: 'empty', opening: 476, received: 300, issue: 100, closing: 676 },
]

describe('ReportsPage stock', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/v1/reports/stock')
          ? new Response(JSON.stringify(stock), { status: 200 })
          : new Response('[]', { status: 200 }),
      ),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows a full and an empty row per cylinder: A + B − C = closing', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Closing (A+B−C)')).toBeInTheDocument()
    const [, fullRow, emptyRow] = screen.getAllByRole('row')
    expect(within(fullRow).getByText('Full')).toBeInTheDocument()
    expect(within(fullRow).getByText('276')).toBeInTheDocument()
    expect(within(fullRow).getByText('426')).toBeInTheDocument()
    expect(within(emptyRow).getByText('Empty')).toBeInTheDocument()
    expect(within(emptyRow).queryByText('erv')).not.toBeInTheDocument()
    expect(within(emptyRow).getByText('676')).toBeInTheDocument()
    expect(screen.queryByText('Damaged / other')).not.toBeInTheDocument()
  })
})

const purchases = {
  start: '2026-11-01',
  end: '2026-11-28',
  rows: [
    {
      entry_id: 'e1',
      business_date: '2026-11-10',
      invoice_no: 'IOC-1',
      items: '14.2 kg Domestic × 100',
      cylinders: 100,
      accessories: 0,
      amount: '85000',
      vendor_name: 'IOC',
      entered_by: 'Office',
    },
    {
      entry_id: 'e2',
      business_date: '2026-11-12',
      invoice_no: 'IOC-1',
      items: '14.2 kg Domestic × 20',
      cylinders: 20,
      accessories: 0,
      amount: null,
      vendor_name: null,
      entered_by: 'Office',
    },
  ],
  cylinders: 120,
  accessories: 0,
  amount: '85000',
  missing_amount: 1,
}

const sales = {
  start: '2026-11-01',
  end: '2026-11-28',
  rows: [
    { business_date: '2026-11-10', invoices: 3, cylinders: 90, amount: '90000', cash: '50000', upi: '30000', online: '5000', balance: '5000' },
  ],
  invoices: 3,
  cylinders: 90,
  amount: '90000',
  cash: '50000',
  upi: '30000',
  online: '5000',
  balance: '5000',
  purchases: '85000',
  expenses: '7000',
  profit: '-2000',
}

describe('ReportsPage purchases and sales', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/v1/reports/purchases')
          ? new Response(JSON.stringify(purchases), { status: 200 })
          : url.includes('/v1/reports/sales')
            ? new Response(JSON.stringify(sales), { status: 200 })
            : new Response('[]', { status: 200 }),
      ),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  const show = (tab: string) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[`/reports?tab=${tab}`]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

  it('lists each ac4 entry with its amount, and flags missing amounts', async () => {
    show('purchases')
    expect(await screen.findByText('14.2 kg Domestic × 100')).toBeInTheDocument()
    expect(screen.getAllByText('IOC-1')).toHaveLength(2) // the same invoice may repeat
    expect(screen.getByText('not entered')).toBeInTheDocument()
    expect(screen.getByText(/1 entry has no amount yet/)).toBeInTheDocument()
  })

  it('ends the sales report with profit or loss', async () => {
    show('sales')
    expect(await screen.findByText('Cost of the cylinders sold')).toBeInTheDocument()
    expect(screen.getByText('Loss')).toBeInTheDocument()
    expect(screen.queryByText('Profit')).not.toBeInTheDocument()
  })
})
