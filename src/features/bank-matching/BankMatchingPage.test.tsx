import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show, type Call } from '@/test/serve'
import { BankMatchingPage } from './BankMatchingPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const account = {
  account_id: 'a1', name: 'SBI · current', first_entry: '2026-12-01', statement_until: '2026-12-20', bank_balance: '982.30',
  app_balance: '1000.00', not_in_app: 1, not_in_app_total: '-17.70', not_in_bank: 1, not_in_bank_total: '500.00',
}
const empty = { ...account, account_id: 'a2', name: 'HDFC · savings', statement_until: null, bank_balance: null, app_balance: null, not_in_app: 0, not_in_bank: 0 }
const line = { id: 'l1', date: '2026-12-02', description: 'SMS CHARGES', reference: null, amount: '-17.70' }
const entry = { id: 'e1', date: '2026-12-03', description: 'Deposit', amount: '500.00', is_late: true }
const small = { id: 'e2', date: '2026-12-02', description: 'Charges', amount: '-17.70', is_late: false }
const detail = {
  account, lines: [line], entries: [entry, small],
  matches: [{ id: 'k1', is_auto: true, lines: [{ ...line, id: 'l9', amount: '90.00' }], entries: [{ ...entry, id: 'e9', amount: '90.00' }] }],
  statements: [{ id: 's1', file_name: 'dec.csv', start_date: '2026-12-01', end_date: '2026-12-20', closing_balance: '982.30', lines: 2, uploaded_by: 'Owner', uploaded_at: '2026-12-21T00:00:00Z' }],
}
const answers = {
  '/statements': { added: 2, already_there: 1, ignored: 0, matched: 1, not_in_app: 1 },
  '/v1/bank-matching/a1': detail,
  '/v1/bank-matching/a2': { ...detail, account: empty, lines: [], entries: [], matches: [], statements: [] },
  '/v1/bank-matching': [account, empty],
  '/v1/expense-items': [{ id: 'x1', name: 'Bank charges', active: true }],
  '/v1/expenses': {},
}
const sent = (calls: Call[]) => calls.filter((c) => c.method === 'POST')

describe('BankMatchingPage', () => {
  let calls: Call[]
  beforeEach(() => {
    calls = serve(answers, 201)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows each account, what differs and which entries are late', async () => {
    show(<BankMatchingPage />)
    expect(await screen.findByText('2 to check')).toBeInTheDocument()
    expect(screen.getByText('No statement yet')).toBeInTheDocument()
    expect(screen.getAllByText('-₹17.70').length).toBeGreaterThan(0)
    expect(await screen.findByText('Late')).toBeInTheDocument()
  })

  it('uploads a file for the chosen account and says what happened', async () => {
    show(<BankMatchingPage />, '/bank-matching?account=a2')
    const input = await screen.findByLabelText('Bank statement file')
    fireEvent.change(input, { target: { files: [new File(['Date,Amount'], 'dec.csv')] } })
    expect(await screen.findByRole('status')).toHaveTextContent('2 entries added. 1 were already here. 1 bank entry is not in the app.')
    expect(sent(calls)[0].url).toContain('/v1/bank-matching/a2/statements')
    expect(sent(calls)[0].body).toEqual({ file_name: 'dec.csv', content_base64: btoa('Date,Amount'), ignore_before: '2026-12-01' })
  })

  it('matches by hand only when both sides are equal', async () => {
    show(<BankMatchingPage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /SMS CHARGES/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Deposit/ }))
    const button = screen.getByRole('button', { name: 'These are the same money' })
    expect(button).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: /Deposit/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Charges 02/ }))
    expect(screen.getByText(/two sides are equal/)).toBeInTheDocument()
    fireEvent.click(button)
    await waitFor(() => expect(sent(calls)[0]?.body).toEqual({ line_ids: ['l1'], entry_ids: ['e2'] }))
  })

  it('enters a bank charge as an expense from that account, on its day', async () => {
    show(<BankMatchingPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Enter it' }))
    await screen.findByRole('option', { name: 'Expense: Bank charges' })
    fireEvent.change(screen.getByLabelText('What was it?'), { target: { value: 'x1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(calls)).toHaveLength(1))
    expect(sent(calls)[0].body).toEqual({
      business_date: '2026-12-02', amount: 17.7, method: 'digital', bank_account_id: 'a1', note: 'SMS CHARGES', item_id: 'x1',
    })
  })

  it('undoes a match and deletes a statement after asking', async () => {
    show(<BankMatchingPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(sent(calls)[0]?.url).toContain('/matches/k1/undo'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete dec.csv' }))
    expect(sent(calls)).toHaveLength(1)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(sent(calls)[1]?.url).toContain('/statements/s1/delete'))
  })
})
