import { useState, type FormEvent } from 'react'
import { useUpdateUserV1UsersUserIdPatch } from '@/api/generated/users/users'
import type { UserOut } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { detailOf } from '@/lib/apiError'

const MIN_LENGTH = 8

interface ResetPasswordProps {
  user: UserOut
  onClose: () => void
}

/** The owner sets a new password for someone who forgot theirs; it signs them out everywhere. */
export function ResetPassword({ user, onClose }: ResetPasswordProps) {
  const patch = useUpdateUserV1UsersUserIdPatch()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const res = await patch.mutateAsync({ userId: user.id, data: { password } })
      if (res.status === 200) setDone(true)
      else setError(detailOf(res.data, 'Could not change the password.'))
    } catch {
      setError('Could not reach the server. Try again.')
    }
  }

  return (
    <Modal open onClose={onClose} title={`New password for ${user.name}`}>
      {done ? (
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-ink" role="status">
            Password changed. Tell {user.name} the new one. They have been signed out everywhere.
          </p>
          <Button onClick={onClose}>Close</Button>
        </div>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-4">
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-[13px] font-medium text-ink">
              New password
            </label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`At least ${MIN_LENGTH} characters`}
            />
          </div>
          {error ? (
            <div className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad" role="alert">
              {error}
            </div>
          ) : null}
          <Button type="submit" disabled={password.length < MIN_LENGTH || patch.isPending}>
            {patch.isPending ? 'Saving…' : 'Change password'}
          </Button>
        </form>
      )}
    </Modal>
  )
}
