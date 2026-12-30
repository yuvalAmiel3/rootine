import type { IdentifyResponse, PlantPhoto } from '@rootine/shared';

/** How the two halves of sending a new photo of a plant ended. */
export interface UploadResult {
  /** Saving it: the upload to storage and adding it to the plant. */
  photo: PromiseSettledResult<PlantPhoto>;
  /** The AI reading of the same photo. */
  scan: PromiseSettledResult<IdentifyResponse>;
}

// What the screen shows after sending a photo:
//  - 'failed': the photo was not saved, whatever the reading did. Stay, and offer a retry.
//  - 'saved-unread': saved, but with no reading: the scan failed (quota, timeout, network), it found no
//    plant, or it has no `analysisId` (the server could not keep it, so it cannot be linked to the photo).
//    Go to History and say we couldn't read it this time.
//  - 'read': saved with a reading. A plant whose health is "unclear" counts: it was read. Go to History.
export type UploadOutcome = 'read' | 'saved-unread' | 'failed';

export function uploadOutcome(result: UploadResult): UploadOutcome {
  // The photo is the main thing: if it wasn't saved, nothing else matters.
  if (result.photo.status === 'rejected') {
    return 'failed';
  }

  // The reading is the extra: the photo is saved, but the AI never read it.
  if (result.scan.status === 'rejected') {
    return 'saved-unread';
  }

  const scan = result.scan.value;
  if (!scan.isPlant || !scan.analysisId) {
    return 'saved-unread';
  }

  // Read, including an "unclear" health reading.
  return 'read';
}