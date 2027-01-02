import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { CustomerOut } from '@/api/generated/model'
import { serve, show } from '@/test/serve'
import { CustomerDialog } from './CustomerDialog'

const customer = { id: 'k1', name: 'Hotel Annam', is_active: true, gstin: '33ABCDE1234F1Z5', gst_rate: '18.00' } as CustomerOut

describe('CustomerDialog', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('clears a detail when its box is emptied', async () => {
    const calls = serve({ '/v1/customers/k1': customer })
    const onClose = vi.fn()
    show(<CustomerDialog customer={customer} onClose={onClose} />)
    fireEvent.change(screen.getByLabelText(/GSTIN/), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText(/Own GST/), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls[0]).toMatchObject({ method: 'PATCH', body: { name: 'Hotel Annam', gstin: null, gst_rate: 5 } })
  })

  it('stays open with the reason when refused', async () => {
    serve({ '/v1/customers/k1': { detail: 'A customer with this name already exists' } }, 409)
    const onClose = vi.fn()
    show(<CustomerDialog customer={customer} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
    expect(onClose).not.toHaveBeenCalled()
  })
})
