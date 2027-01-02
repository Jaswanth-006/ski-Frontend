import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show, type Call } from '@/test/serve'
import { OwnerMoneyPage } from './OwnerMoneyPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const mani = { id: 's1', name: 'Mani', monthly_salary: '12000.00', is_active: true, advance_balance: '3000.00', last_salary_date: null }
const paid = {
  id: 'm1', business_date: '2026-12-05', kind: 'salary', amount: '12000.00', advance_cut: '2000.00', method: 'cash',
  bank_account_id: null, staff_id: 's1', staff_name: 'Mani', note: null, created_at: '2026-12-05T10:00:00Z',
}
const sent = (calls: Call[]) => calls.filter((c) => c.method === 'POST')

describe('OwnerMoneyPage', () => {
  let calls: Call[]
  beforeEach(() => {
    calls = serve({ '/v1/staff': [mani], '/v1/money-movements': [paid] }, 201)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('fills in the salary, takes off the advance and says what to pay', async () => {
    show(<OwnerMoneyPage />)
    await screen.findByRole('button', { name: 'Change Mani' })
    fireEvent.change(screen.getByLabelText('What happened'), { target: { value: 'salary' } })
    fireEvent.change(screen.getByLabelText('Staff member'), { target: { value: 's1' } })
    expect(screen.getByLabelText('Full salary ₹')).toHaveValue(12000)
    fireEvent.change(screen.getByLabelText('Cut for advance ₹'), { target: { value: '2500' } })
    expect(screen.getByText('₹9,500')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(calls)).toHaveLength(1))
    expect(sent(calls)[0].body).toMatchObject({ kind: 'salary', amount: 12000, advance_cut: 2500, staff_id: 's1', method: 'cash' })
  })

  it('shows what was really paid, and stops an entry without an amount', async () => {
    show(<OwnerMoneyPage />)
    expect(await screen.findByText('-10,000')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('above zero')
    expect(sent(calls)).toHaveLength(0)
  })

  it('corrects an entry with a reason', async () => {
    show(<OwnerMoneyPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Salary of 05-12-2026' }))
    expect(screen.getByLabelText('Correct advance cut')).toHaveValue(2000)
    fireEvent.change(screen.getByLabelText('Correct amount'), { target: { value: '12500' } })
    fireEvent.change(screen.getByPlaceholderText(/wrong amount/), { target: { value: 'typed wrong' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save change' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
      kind: 'salary', amount: 12500, advance_cut: 2000, staff_id: 's1', reason: 'typed wrong',
    }))
  })

  it('deletes with a reason and adds staff', async () => {
    show(<OwnerMoneyPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Salary of 05-12-2026' }))
    fireEvent.change(screen.getByPlaceholderText(/wrong amount/), { target: { value: 'typed twice' } })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(sent(calls)[0]?.url).toContain('/v1/money-movements/m1/delete'))
    fireEvent.click(screen.getByRole('button', { name: 'Add staff' }))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: ' Ravi ' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1) as HTMLElement)
    await waitFor(() => expect(sent(calls)[1]?.body).toEqual({ name: 'Ravi' }))
  })
})
