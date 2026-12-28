import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { healthyCondition } from '@/test/fixtures'
import { server } from '@/test/server'
import { ApiError } from './api'
import { identifyPlant } from './identify-api'

const answer = { isPlant: true, candidates: [{ commonName: 'Monstera', scientificName: null, confidence: 0.9 }], note: null, condition: healthyCondition }

describe('identifyPlant', () => {
  it('posts the photo as multipart in the "photo" field, with no JSON content type', async () => {
    let contentType = ''
    server.use(
      http.post('/api/plants/identify', async ({ request }) => {
        contentType = request.headers.get('content-type') ?? ''
        return HttpResponse.json(answer)
      }),
    )

    await expect(identifyPlant(new Blob(['jpeg'], { type: 'image/jpeg' }))).resolves.toEqual(answer)

    expect(contentType).toMatch(/^multipart\/form-data; boundary=/)
  })

  it('keeps the id of the saved analysis, and does not need one', async () => {
    const analysisId = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11'
    server.use(http.post('/api/plants/identify', () => HttpResponse.json({ ...answer, analysisId })))
    await expect(identifyPlant(new Blob(['x']))).resolves.toEqual({ ...answer, analysisId })

    server.use(http.post('/api/plants/identify', () => HttpResponse.json(answer)))
    await expect(identifyPlant(new Blob(['x']))).resolves.not.toHaveProperty('analysisId')
  })

  it('fails loudly when the analysis id is not a uuid', async () => {
    server.use(http.post('/api/plants/identify', () => HttpResponse.json({ ...answer, analysisId: 'nope' })))
    await expect(identifyPlant(new Blob(['x']))).rejects.toThrow()
  })

  it('fails loudly when the answer does not match the shared schema', async () => {
    server.use(http.post('/api/plants/identify', () => HttpResponse.json({ isPlant: 'maybe' })))
    await expect(identifyPlant(new Blob(['x']))).rejects.toThrow()
  })

  it('fails loudly when the answer has no condition', async () => {
    const { condition: _condition, ...withoutCondition } = answer
    server.use(http.post('/api/plants/identify', () => HttpResponse.json(withoutCondition)))
    await expect(identifyPlant(new Blob(['x']))).rejects.toThrow()
  })

  it('throws ApiError with the status and message of an error answer', async () => {
    server.use(http.post('/api/plants/identify', () => HttpResponse.json({ message: 'Slow down' }, { status: 429 })))
    await expect(identifyPlant(new Blob(['x']))).rejects.toMatchObject({ status: 429, message: 'Slow down' })
    await expect(identifyPlant(new Blob(['x']))).rejects.toBeInstanceOf(ApiError)
  })
})
