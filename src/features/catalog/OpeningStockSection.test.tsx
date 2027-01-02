import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { OpeningStockSection } from './OpeningStockSection'

vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ role: 'super_admin' }) }))

const opening = {
  as_of: '2026-12-01',
  rows: [
    { cylinder_type_id: 't14', accessory_id: null, condition: 'full', label: '14.2 kg Domestic', qty: 300 },
    { cylinder_type_id: 't14', accessory_id: null, condition: 'empty', label: '14.2 kg Domestic', qty: 0 },
    { cylinder_type_id: null, accessory_id: 'a1', condition: null, label: 'Regulator', qty: 0 },
  ],
}

describe('OpeningStockSection', () => {
  let put: unknown[]

  beforeEach(() => {
    put = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          put.push(JSON.parse(String(init.body)))
          return new Response(JSON.stringify(opening), { status: 200 })
        }
        return new Response(JSON.stringify(opening), { status: 200 })
      }),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows full / empty per cylinder and accessories, and saves them as on a date', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OpeningStockSection />
      </QueryClientProvider>,
    )
    const full = await screen.findByLabelText('14.2 kg Domestic full')
    await waitFor(() => expect(full).toHaveValue(300))
    expect(screen.getByLabelText('Opening stock date')).toHaveValue('2026-12-01')

    fireEvent.change(screen.getByLabelText('14.2 kg Domestic empty'), { target: { value: '120' } })
    fireEvent.change(screen.getByLabelText('Regulator'), { target: { value: '15' } })
    fireEvent.click(screen.getByRole('button', { name: /save opening stock/i }))

    await waitFor(() => expect(put).toHaveLength(1))
    expect(put[0]).toEqual({
      as_of: '2026-12-01',
      lines: [
        { cylinder_type_id: 't14', accessory_id: null, condition: 'full', qty: 300, unit_cost: null },
        { cylinder_type_id: 't14', accessory_id: null, condition: 'empty', qty: 120, unit_cost: null },
        { cylinder_type_id: null, accessory_id: 'a1', condition: null, qty: 15, unit_cost: null },
      ],
    })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })
})
