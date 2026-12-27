import { ApiError } from './api'
import { UnreadableImageError } from './resize-image'

// How long a wait still counts as "try again in a moment". Longer than this (a daily limit, say),
// the screen says what the API said and offers typing the species instead of a button that cannot work.
export const MAX_RETRY_WAIT_SECONDS = 120

export type ProblemKind = 'busy' | 'error' | 'unreadable'

export type Problem = {
  kind: ProblemKind
  heading: string
  body: string
  /** "Try again" makes sense: it re-sends the same photo. */
  canRetry: boolean
}

// What went wrong, in words for the user. 429 and 503 are the AI being busy or off (the API's own
// message says which and what to do); everything else is an honest "something went wrong".
// A 429 with a short wait is the per-minute limit ("you are identifying plants too fast"): "Just a
// moment" matches that body. A longer wait (the daily limits) and a 503 are "a short break".
export function problemFor(error: unknown): Problem {
  if (error instanceof UnreadableImageError) {
    return {
      kind: 'unreadable',
      heading: "We couldn't read that photo",
      body: 'Try a JPEG, PNG or WebP image.',
      canRetry: false,
    }
  }
  if (error instanceof ApiError && (error.status === 429 || error.status === 503)) {
    const canRetry = error.retryAfter !== undefined && error.retryAfter <= MAX_RETRY_WAIT_SECONDS
    return {
      kind: 'busy',
      heading: error.status === 429 && canRetry ? 'Just a moment' : 'Our AI is taking a short break',
      body: canRetry ? `${error.message} Your photo is kept.` : error.message,
      canRetry,
    }
  }
  const heading = 'Something went wrong'
  if (error instanceof ApiError && error.status === 504) {
    return { kind: 'error', heading, body: 'Identifying the photo took too long. Your photo is kept, so you can try again.', canRetry: true }
  }
  if (error instanceof ApiError && error.status === 0) {
    return { kind: 'error', heading, body: "We couldn't reach the server. Check your connection, then try again.", canRetry: true }
  }
  if (error instanceof ApiError && error.status === 502) {
    return { kind: 'error', heading, body: "We couldn't read the answer for this photo. Try again, or type the species yourself.", canRetry: true }
  }
  return { kind: 'error', heading, body: "We couldn't identify the photo. Try again, or type the species yourself.", canRetry: true }
}
