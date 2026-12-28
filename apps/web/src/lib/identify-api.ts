import { identifyResponseSchema, type IdentifyResponse } from '@rootine/shared'
import { request } from './api'

// Sends a photo (already resized) to the API, which asks the model. The answer is parsed with the
// shared schema, so a contract change fails loudly here. The photo is not stored; the answer is saved
// on the server, and its `analysisId` (when there is one) is what the add-plant call will send.
export async function identifyPlant(photo: Blob, signal?: AbortSignal): Promise<IdentifyResponse> {
  const form = new FormData()
  form.append('photo', photo, 'photo.jpg')
  const res = await request('/api/plants/identify', { method: 'POST', body: form, signal })
  return identifyResponseSchema.parse(await res.json())
}
