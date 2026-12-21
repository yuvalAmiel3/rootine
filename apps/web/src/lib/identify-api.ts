import { identificationResultSchema, type IdentificationResult } from '@rootine/shared'
import { request } from './api'

// Sends a photo (already resized) to the API, which asks the model. The answer is parsed with the
// shared schema, so a contract change fails loudly here. Nothing is saved by this call.
export async function identifyPlant(photo: Blob, signal?: AbortSignal): Promise<IdentificationResult> {
  const form = new FormData()
  form.append('photo', photo, 'photo.jpg')
  const res = await request('/api/plants/identify', { method: 'POST', body: form, signal })
  return identificationResultSchema.parse(await res.json())
}
