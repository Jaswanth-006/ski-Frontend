import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { CorrectionsPage } from './CorrectionsPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))

const expense = (id: string, amount: string, note: string | null, bank: string | null = null) => ({
  id,
  business_date: '2026-11-13',
  item_id: 'fuel',
  item_name: 'Fuel',
  amount,
  method: bank ? 'digital' : 'cash',
  bank_account_id: bank,
  note,
  delivery_id: null,
  delivery_name: null,
  created_at: '2026-11-13T10:00:00Z',
})

describe('CorrectionsPage · expenses', () => {
  let calls: { url: string; method: string; body: unknown }[]
  let editStatus: number
  let expenses: unknown[] | null

  beforeEach(() => {
    calls = []
    editStatus = 204
    expenses = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null })
        if (method === 'PUT') {
          return editStatus === 204
            ? new Response(null, { status: 204 })
            : new Response(JSON.stringify({ detail: '2026-11-13 is closed — only the owner can change it' }), {
                status: editStatus,
              })
        }
        if (url.includes('/v1/bank-accounts')) {
          const account = (id: string, bank_name: string) => ({ id, bank_name, account_type: 'current', is_active: true })
          return new Response(JSON.stringify([account('acc0', 'HDFC'), account('acc1', 'SBI')]), { status: 200 })
        }
        if (url.includes('/v1/expense-items')) {
          return new Response(JSON.stringify([{ id: 'fuel', name: 'Fuel', is_active: true }]), { status: 200 })
        }
        if (url.includes('/v1/expenses')) {
          return new Response(
            JSON.stringify(expenses ?? [expense('e1', '300', null), expense('e2', '1000', 'route · invoice 1045')]),
            { status: 200 },
          )
        }
        return new Response('[]', { status: 200 })
      }),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  const renderPage = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/corrections?tab=expenses&date=2026-11-13']}>
          <Routes>
            <Route path="/corrections" element={<CorrectionsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

  it('keeps the bank account when a bank-paid expense is edited', async () => {
    expenses = [expense('e3', '600', 'by bank', 'acc1')]
    renderPage()
    const row = (await screen.findByText('by bank')).closest('tr')!
    fireEvent.click(within(row).getByRole('button', { name: /edit/i }))
    expect(await screen.findByRole('option', { name: 'SBI · current' })).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText('e.g. wrong amount typed'), { target: { value: 'typo' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toBeTruthy())
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ method: 'digital', bank_account_id: 'acc1' })
  })

  it('edits an expense with a reason; a sale route expense points to its invoice', async () => {
    renderPage()
    expect(await screen.findByText('Part of invoice 1045 — edit the invoice')).toBeInTheDocument()
    // Only the standalone expense can be edited here.
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' })
    const save = within(dialog).getByRole('button', { name: 'Save change' })
    expect(save).toBeDisabled() // reason required

    fireEvent.change(within(dialog).getByDisplayValue('300'), { target: { value: '250' } })
    fireEvent.change(within(dialog).getByPlaceholderText(/wrong amount/i), { target: { value: 'typo' } })
    fireEvent.click(save)

    await waitFor(() => {
      const put = calls.find((c) => c.method === 'PUT')
      expect(put?.url).toContain('/v1/expenses/e1')
      expect(put?.body).toMatchObject({ reason: 'typo', amount: 250, item_id: 'fuel', method: 'cash' })
    })
  })

  it("shows the server's reason when a change is refused", async () => {
    editStatus = 409
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' })
    fireEvent.change(within(dialog).getByPlaceholderText(/wrong amount/i), { target: { value: 'late fix' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save change' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('only the owner can change it')
  })
})

describe('CorrectionsPage · deposits', () => {
  beforeEach(() => {
    const dep = (id: string, saleId: string | null, note: string | null) => ({
      id,
      business_date: '2026-11-13',
      amount: '3000',
      source_kind: 'cashier_box',
      source_label: 'Cashier box',
      dest_kind: 'bank_account',
      dest_label: 'SBI · Current',
      method: 'upi',
      note,
      sale_id: saleId,
      created_at: '2026-11-13T10:00:00Z',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/v1/transfers')
          ? new Response(
              JSON.stringify([dep('t1', 's1', 'UPI · invoice SL00002'), dep('t2', null, 'own deposit')]),
              { status: 200 },
            )
          : new Response('[]', { status: 200 }),
      ),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it("sends a sale's deposits to their invoice instead of editing them", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/corrections?tab=deposits&date=2026-11-13']}>
          <Routes>
            <Route path="/corrections" element={<CorrectionsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const link = await screen.findByRole('link', { name: 'From invoice SL00002' })
    expect(link).toHaveAttribute('href', '/corrections?tab=invoices&date=2026-11-13')
    // Only the deposit you recorded yourself can be edited here.
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1)
  })
})
