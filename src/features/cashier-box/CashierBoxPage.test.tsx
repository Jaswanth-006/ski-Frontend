import { screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { serve, show } from '@/test/serve'
import { CashierBoxPage } from './CashierBoxPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const box = {
  date: '2026-12-19', opening: '10000', collected: '0', repaid: '0', deposited_in: '0', other_in: '500', expenses: '0',
  deposited_out: '0', other_out: '3000', closing: '7500', hand_cash_opening: '10000', hand_cash_collected: '0',
  hand_cash_repaid: '0', hand_cash_closing: '7500',
}

describe('CashierBoxPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows why the box and the notes went down when staff or the owner were paid', async () => {
    serve({ '/v1/cashier-box': box })
    show(<CashierBoxPage />)
    expect(await screen.findByText('Taken by the owner, staff pay and advances')).toBeInTheDocument()
    expect(screen.getByText("Starting cash, owner's money, other income")).toBeInTheDocument()
    expect(screen.getByText('Cash paid out & deposited')).toBeInTheDocument()
    expect(screen.getByText('₹2,500')).toBeInTheDocument()
  })
})
