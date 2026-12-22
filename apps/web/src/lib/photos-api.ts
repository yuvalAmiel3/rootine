import { photoUploadResponseSchema } from '@rootine/shared'
import { ApiError, request } from './api'

// Gets a photo into storage in two steps: ask the API for permission, then send the file straight
// to the address it names (S3 in production). Returns the upload id, which is passed when the plant
// is saved so the API can attach the photo to it. Nothing belongs to a plant after this call, and
// storage deletes an upload that is never attached after a day.
export async function uploadPhoto(photo: Blob): Promise<string> {
  const res = await request('/api/photo-uploads', { method: 'POST' })
  const { uploadId, url, fields } = photoUploadResponseSchema.parse(await res.json())

  const form = new FormData()
  // Storage reads the form fields in order and needs the file last.
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  form.append('file', photo, 'photo.jpg')

  let sent: Response
  try {
    // Not request(): this is often another origin (S3), which must not get our headers. Cookies are
    // only sent to our own origin, which is what the local development route needs.
    sent = await fetch(new URL(url, window.location.origin), { method: 'POST', body: form })
  } catch {
    throw new ApiError(0, 'Network error')
  }
  if (!sent.ok) throw new ApiError(sent.status, 'The photo could not be uploaded.')
  return uploadId
}
