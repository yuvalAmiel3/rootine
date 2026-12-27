import { ApiError } from '@/lib/api'
import { authErrorMessage } from '@/lib/auth-errors'
import { useDemoLogin } from '@/lib/auth'

// "Try the demo": signs in as the demo user, with the message to show when it fails. Used by the
// Welcome screen and the sign-in card.
export function useDemo() {
  const demo = useDemoLogin()
  // 404: the server has the demo turned off. 503: the demo user is not set up.
  const message = !demo.isError
    ? null
    : demo.error instanceof ApiError && (demo.error.status === 404 || demo.error.status === 503)
      ? 'The demo is not available right now.'
      : authErrorMessage(demo.error)
  return { start: () => demo.mutate(), pending: demo.isPending, message }
}
