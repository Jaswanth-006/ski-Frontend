import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show } from '@/test/serve'
import { ExpensesPage } from './ExpensesPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

describe('ExpensesPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the bank account a digital expense was paid from', async () => {
    const calls = serve(
      {
        '/v1/expense-items': [{ id: 'fuel', name: 'Fuel', is_active: true }],
        '/v1/bank-accounts': [{ id: 'acc1', bank_name: 'SBI', account_type: 'current', is_active: true }],
      },
      201,
    )
    show(<ExpensesPage />)
    const fuel = await screen.findByRole('option', { name: 'Fuel' })
    fireEvent.change(fuel.parentElement!, { target: { value: 'fuel' } })
    expect(screen.queryByLabelText('Paid from')).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('option', { name: 'Digital' }).parentElement!, { target: { value: 'digital' } })
    expect(screen.getByLabelText('Paid from')).toHaveValue('acc1')
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '600' } })
    fireEvent.click(screen.getByRole('button', { name: /add/i }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ amount: 600, bank_account_id: 'acc1' })
  })
})
