import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MoneyForm } from '@/features/owner-money/MoneyForm'
import { serve, show } from '@/test/serve'
import { HoldingsPage } from './HoldingsPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const van = { id: 'v1', kind: 'asset', name: 'Van', depreciation_rate: '15.00', balance: '85000.00', closed_on: null }
const loan = { id: 'l1', kind: 'loan', name: 'State Bank', depreciation_rate: null, balance: '40000.50', closed_on: null }
const row = { holding_id: 'v1', name: 'Van', rate: '15.00', opening: '100000.00', added: '0', added_late: '0', sold: '0', amount: '15000.00', saved: false }
const year = { start: '2025-04-01', end: '2026-03-31', can_save: true, rows: [row], total: '15000.00' }
const history = [{ id: 'm1', date: '2026-05-02', what: 'Bought on loan', change: '85000.00', balance: '85000.00', interest: '0', with_money: false }]
const answers = { '/holdings/depreciation': year, '/holdings/v1': { ...van, lines: history }, '/holdings': [van, loan] }

describe('Vehicles & Loans', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lists what is owned and owed, and adds one with its value from before', async () => {
    const calls = serve(answers, 201)
    show(<HoldingsPage />)
    expect(await screen.findByRole('button', { name: 'Open State Bank' })).toBeInTheDocument()
    expect(screen.getAllByText('40,000.50')).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Scooter' } })
    fireEvent.change(screen.getByLabelText('Before this app'), { target: { value: '30000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ kind: 'asset', name: 'Scooter', depreciation_rate: null, opening_amount: 30000 })
  })

  it('saves the value lost in a finished year', async () => {
    const calls = serve(answers)
    show(<HoldingsPage />)
    expect(await screen.findByText('Not saved')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save to the books' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.includes('/holdings/depreciation?year='))).toBe(true))
  })

  it('shows the history and says why it cannot be closed', async () => {
    serve({ ...answers, '/close': { detail: 'Enter the sale first' } }, 409)
    show(<HoldingsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open Van' }))
    expect(await screen.findByText('Bought on loan', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sold it' })).toHaveAttribute('href', '/owner-money?kind=asset_sold&holding=v1')
    fireEvent.click(screen.getByRole('button', { name: 'Sold or gone: close it' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('opens the money form ready for the loan, with the interest apart', async () => {
    const calls = serve(answers, 201)
    show(<MoneyForm staff={[]} />, '/owner-money?kind=loan_paid&holding=l1')
    expect(await screen.findByRole('option', { name: 'State Bank' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Amount ₹'), { target: { value: '5000' } })
    fireEvent.change(screen.getByLabelText('Interest inside it ₹'), { target: { value: '6000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('interest')
    fireEvent.change(screen.getByLabelText('Interest inside it ₹'), { target: { value: '400' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ kind: 'loan_paid', holding_id: 'l1', amount: 5000, interest: 400 })
  })
})
