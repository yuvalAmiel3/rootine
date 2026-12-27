import { describe, expect, it } from 'vitest'
import { ApiError } from './api'
import { MAX_RETRY_WAIT_SECONDS, problemFor } from './identify-problem'
import { UnreadableImageError } from './resize-image'

describe('problemFor', () => {
  it('429 with a wait of up to 2 minutes: "Just a moment" (the per-minute limit), and Try again is offered', () => {
    for (const wait of [1, 60, MAX_RETRY_WAIT_SECONDS]) {
      const problem = problemFor(new ApiError(429, 'Too fast.', wait))
      expect(problem).toMatchObject({ kind: 'busy', heading: 'Just a moment', canRetry: true })
      expect(problem.body).toContain('Too fast.')
    }
  })

  it('429 with a longer wait, or none: "a short break", the API message as it is, and no Try again', () => {
    for (const wait of [MAX_RETRY_WAIT_SECONDS + 1, 3600, undefined]) {
      expect(problemFor(new ApiError(429, "Today's limit.", wait))).toMatchObject({
        kind: 'busy',
        heading: 'Our AI is taking a short break',
        body: "Today's limit.",
        canRetry: false,
      })
    }
  })

  it('503 (the AI is off) is always "a short break", and Try again only if the API gave a short wait', () => {
    const heading = 'Our AI is taking a short break'
    expect(problemFor(new ApiError(503, 'Not available.'))).toMatchObject({ kind: 'busy', heading, canRetry: false })
    expect(problemFor(new ApiError(503, 'Not available.', 30))).toMatchObject({ kind: 'busy', heading, canRetry: true })
  })

  it.each([504, 502, 0, 500])('a %s is "Something went wrong" (never a break) and can be retried', (status) => {
    const problem = problemFor(new ApiError(status, 'x'))
    expect(problem).toMatchObject({ kind: 'error', heading: 'Something went wrong', canRetry: true })
    expect(problem.body).not.toMatch(/break/i)
  })

  it('an unknown error is "Something went wrong" too', () => {
    expect(problemFor(new Error('boom'))).toMatchObject({ kind: 'error', heading: 'Something went wrong' })
  })

  it('a photo that cannot be read is its own case, with no retry of the same photo', () => {
    expect(problemFor(new UnreadableImageError())).toMatchObject({ kind: 'unreadable', canRetry: false })
  })
})
