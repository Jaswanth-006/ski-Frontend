import { fireEvent, screen } from '@testing-library/react'
import type { UserOut } from '@/api/generated/model'
import { serve, show } from '@/test/serve'
import { ResetPassword } from './ResetPassword'

describe('ResetPassword', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('needs 8 characters, then changes only the password', async () => {
    const calls = serve({ '/v1/users/u2': { id: 'u2' } })
    show(<ResetPassword user={{ id: 'u2', name: 'Ravi' } as UserOut} onClose={() => undefined} />)
    const field = screen.getByLabelText('New password')
    const save = screen.getByRole('button', { name: 'Change password' })
    fireEvent.change(field, { target: { value: 'a'.repeat(7) } })
    expect(save).toBeDisabled()
    fireEvent.change(field, { target: { value: 'a'.repeat(8) } })
    fireEvent.click(save)
    expect(await screen.findByRole('status')).toHaveTextContent('Password changed')
    expect(calls[0]).toMatchObject({ method: 'PATCH', body: { password: 'a'.repeat(8) } })
  })
})
