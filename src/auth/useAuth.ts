import { useMeV1MeGet } from '@/api/generated/auth/auth'
import { signOut } from '@/api/fetcher'
import type { UserOut } from '@/api/generated/model'
import { useAuthStore } from '@/state/auth'

export interface AuthInfo {
  user: UserOut | null
  role: string | null
  isAuthenticated: boolean
  isLoading: boolean
  logout: () => void
}

/**
 * Verified identity from GET /v1/me (the server is authoritative). The query only runs
 * once an access token exists; loading is true while it resolves so guards can wait
 * instead of bouncing a just-logged-in user.
 */
export function useAuth(): AuthInfo {
  const accessToken = useAuthStore((s) => s.accessToken)

  const me = useMeV1MeGet({ query: { enabled: !!accessToken, retry: false } })
  const envelope = me.data
  // Signed out means nobody, even while the last answer is still in memory.
  const user = accessToken && envelope?.status === 200 ? envelope.data : null

  return {
    user,
    role: user?.role ?? null,
    isAuthenticated: !!user,
    isLoading: !!accessToken && me.isLoading,
    logout: () => void signOut(),
  }
}
