import { fireEvent, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show } from '@/test/serve'
import { AccountingPage } from './AccountingPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const cash = { code: '1000', name: 'Cash in cashier box', kind: 'asset', debit: '500.50', credit: '0.00' }
const row = (name: string, amount: string, code = '') => ({
  name, amount, previous: '0.00', parts: code ? [{ code, name: `${name} account`, amount, previous: '0.00' }] : [],
})
const answers = {
  '/annual/': {
    start: '2026-04-01', end: '2027-03-31', previous_start: '2025-04-01', previous_end: '2026-03-31',
    income: [row('Revenue from operations', '900.00', '4000')], total_income: row('Total income', '900.00'),
    expenses: [], total_expenses: row('Total expenses', '0.00'), profit: row('Profit before tax', '900.00'),
    capital: [row('Withdrawals', '-400.00')], capital_closing: row("Owner's capital account", '500.50'),
    liabilities: [], total_liabilities: row('Total', '500.50'), assets: [row('Cash and bank balances', '500.50', '1000')],
    total_assets: row('Total', '500.50'),
  },
  '/trading': {
    start: '2026-12-01', end: '2026-12-30', opening_stock: '500.00', purchases: '9000.00', sales: '2000.00', stock_lost: '0.00',
    closing_stock: '7700.00', cost_of_sales: '1800.00', gross_profit: '200.00',
  },
  '/profit-loss': {
    start: '2026-12-01', end: '2026-12-30', income: [{ code: '4000', name: 'Cylinder sales', amount: '900.00' }],
    total_income: '900.00', cost_of_sales: '1000.00', gross_profit: '-100.00', expenses: [], total_expenses: '0.00',
    net_profit: '-100.00',
  },
  '/balance-sheet': {
    as_of: '2026-12-30', assets: [{ code: '1000', name: 'Cash in cashier box', amount: '500.50' }],
    liabilities: [], equity: [{ code: '', name: 'Profit so far', amount: '500.50' }],
    total_assets: '500.50', total_liabilities: '0.00', total_equity: '500.50',
  },
  '/trial-balance': {
    as_of: '2026-12-30', rows: [cash, { code: '4000', name: 'Cylinder sales', kind: 'income', debit: '0.00', credit: '500.50' }],
    total_debit: '500.50', total_credit: '500.50',
  },
  '/ledger/1000': {
    code: '1000', name: 'Cash in cashier box', opening: '0.00', closing: '500.50', total_debit: '500.50',
    total_credit: '0.00', parties: [],
    rows: [{ entry_id: 1, entry_date: '2026-12-02', narration: 'Sale 11', party_name: null, debit: '500.50', credit: '0.00', balance: '500.50', is_reversal: false }],
  },
  '/journal': [
    { id: 7, entry_date: '2026-12-02', narration: 'Sale 11', reverses_id: null, lines: [{ account_code: '1000', account_name: 'Cash in cashier box', party_name: null, debit: '500.50', credit: '0.00' }] },
  ],
}

describe('AccountingPage', () => {
  beforeEach(() => serve(answers))
  afterEach(() => vi.unstubAllGlobals())

  it('calls a loss a loss', async () => {
    show(<AccountingPage />, '/accounting')
    expect(await screen.findByText('Net loss')).toBeInTheDocument()
  })

  it('lays out a trading account whose two sides are equal', async () => {
    show(<AccountingPage />, '/accounting?tab=trading')
    expect(await screen.findByText('To gross profit')).toBeInTheDocument()
    expect(screen.getAllByText('9,700')).toHaveLength(2)
  })

  it('goes from the trial balance to the ledger of an account, to the paisa', async () => {
    show(<AccountingPage />, '/accounting?tab=trial')
    expect(await screen.findByText('Tallied')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cash in cashier box' }))
    expect(await screen.findByText('Sale 11')).toBeInTheDocument()
    expect(screen.getAllByText('500.50').length).toBeGreaterThan(1)
  })

  it('opens the balance sheet, the journal and an account from an alert link', async () => {
    const first = show(<AccountingPage />, '/accounting?tab=balance')
    expect(await screen.findByText('What the agency has')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Journal' }))
    expect(await screen.findByText('No. 7')).toBeInTheDocument()
    first.unmount()
    show(<AccountingPage />, '/accounting?account=1000')
    expect(await screen.findByText('Sale 11')).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toHaveValue('2000-01-01')
  })

  it('gives the year-end statements with last year beside them, down to the accounts', async () => {
    show(<AccountingPage />, '/accounting?tab=annual')
    expect(await screen.findByRole('table', { name: 'Balance Sheet' })).toHaveTextContent('31-03-2026')
    expect(screen.getByRole('row', { name: /Withdrawals/ })).toHaveTextContent('-400')
    fireEvent.click(screen.getByRole('button', { name: 'Cash and bank balances account' }))
    expect(await screen.findByText('Sale 11')).toBeInTheDocument()
  })
})
