import { useMeV1MeGet } from '@/api/generated/auth/auth'
import { signOut } from '@/api/fetcher'
import type { UserOut } from '@/api/generated/model'
import { useAuthStore } from '@/state/auth'

export interface AuthInfo {
  user: UserOut | null
  role: string | null
  isAuthenticated: boolean
  isLoading: boolean
  /** Signed in here, but the server can't be reached to confirm it. */
  isServerDown: boolean
  logout: () => void
}

const RETRY_MS = 5000

function isDown(me: { status: string; data?: { status: number } }): boolean {
  return me.status === 'error' || (me.data?.status ?? 0) >= 500
}

/**
 * Verified identity from GET /v1/me (the server is authoritative). The query only runs
 * once an access token exists; loading is true while it resolves so guards can wait
 * instead of bouncing a just-logged-in user.
 */
export function useAuth(): AuthInfo {
  const accessToken = useAuthStore((s) => s.accessToken)

  const me = useMeV1MeGet({
    query: {
      enabled: !!accessToken,
      retry: false,
      refetchInterval: (q) => (isDown(q.state) ? RETRY_MS : false),
    },
  })
  const envelope = me.data
  const user = envelope && envelope.status === 200 ? envelope.data : null

  return {
    user,
    role: user?.role ?? null,
    isAuthenticated: !!user,
    isLoading: !!accessToken && me.isLoading,
    isServerDown: !!accessToken && isDown({ status: me.status, data: envelope }),
    logout: () => void signOut(),
  }
}
