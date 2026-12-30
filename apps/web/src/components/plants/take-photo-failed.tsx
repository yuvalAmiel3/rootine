import { CircleAlert } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { MAX_RETRY_WAIT_SECONDS } from '@/lib/identify-problem';
import { UnreadableImageError } from '@/lib/resize-image';
import { IdentifyProblem } from './identify-problem';

// The photo was not saved. "Try again" only when it can work.
export function TakePhotoFailed({
  preview,
  error,
  onRetry,
  onChoose,
  onBack,
}: {
  preview: string | undefined;
  error: unknown;
  onRetry: () => void;
  onChoose: () => void;
  onBack: () => void;
}) {
  const unreadable = error instanceof UnreadableImageError;
  const status = error instanceof ApiError ? error.status : undefined;
  // 409: the plant has its maximum of photos. 429: a limit; only a short wait is worth a retry.
  const refused =
    status === 409 || (status === 429 && !((error as ApiError).retryAfter! <= MAX_RETRY_WAIT_SECONDS));
  const body = unreadable
    ? 'Try a JPEG, PNG or WebP image.'
    : status === 409 || status === 429
      ? (error as ApiError).message
      : status === 0
        ? "We couldn't reach the server. Check your connection, then try again."
        : 'Something went wrong. Please try again.';
  const back = { label: 'Back', onClick: onBack };
  return (
    <IdentifyProblem
      photoUrl={preview}
      icon={<CircleAlert aria-hidden="true" className="size-10" strokeWidth={1.8} />}
      heading={unreadable ? "We couldn't read that file" : "The photo wasn't saved"}
      body={body}
      primary={unreadable ? { label: 'Choose another photo', onClick: onChoose } : refused ? back : { label: 'Try again', onClick: onRetry }}
      secondary={refused ? undefined : back}
      onDismiss={onBack}
    />
  );
}
