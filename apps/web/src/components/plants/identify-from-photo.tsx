import type { IdentificationResult } from '@rootine/shared';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { identifyPlant } from '@/lib/identify-api';
import { resizeImage, UnreadableImageError } from '@/lib/resize-image';
import { IdentifyHowItWorks } from './identify-how-it-works';
import { IdentifyingScreen } from './identifying-screen';

type State =
  | { status: 'idle' }
  | { status: 'working'; preview: string }
  | { status: 'done'; result: IdentificationResult; preview: string }
  | { status: 'error'; message: string };

const TYPE_IT = 'or type the species yourself.';

function errorMessage(error: unknown): string {
  if (error instanceof UnreadableImageError) return 'That photo could not be read. Try a JPEG, PNG or WebP image.';
  // The API's own messages for these already say what to do next.
  if (error instanceof ApiError && (error.status === 429 || error.status === 503)) return error.message;
  return `Could not identify the photo. Try again, ${TYPE_IT}`;
}

// "Identify from photo" for the add-plant form. The photo is shrunk in the browser, sent to the API
// and shown full screen with the scan animation (IdentifyingScreen) while the model works. When
// there are candidates they go to the form with onIdentified (it shows the result sheet); an answer
// without any ("not a plant", "could not tell") is shown here, above the form. Nothing is saved
// here: onPhoto hands the photo to the form, which uploads it only when the plant is added.
//
// autoStart (the bottom nav's round button): try to open the photo picker as soon as the panel
// shows. Browsers only allow that shortly after a tap, so it can be refused (slow connection, some
// mobile browsers). Then nothing opens, and the "Identify from photo" button has focus: one more
// tap or Enter does it.
export function IdentifyFromPhoto({
  onIdentified,
  onPhoto,
  autoStart = false,
}: {
  /** The answer, when it has at least one candidate. */
  onIdentified: (result: IdentificationResult) => void;
  /** The (shrunk) photo, once it has been identified, so the form can save it with the plant. */
  onPhoto?: (photo: Blob) => void;
  autoStart?: boolean;
}) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const preview = state.status === 'working' || state.status === 'done' ? state.preview : null;
  const button = useRef<HTMLButtonElement>(null);

  // Frees the preview image when it is replaced or the panel goes away.
  useEffect(() => (preview ? () => URL.revokeObjectURL(preview) : undefined), [preview]);
  useEffect(() => () => abort.current?.abort(), []);
  const autoStarted = useRef(false);
  // Once only: React's StrictMode runs effects twice in development, and a second click() would
  // open a second picker.
  useEffect(() => {
    if (!autoStart || autoStarted.current) return;
    autoStarted.current = true;
    button.current?.focus();
    input.current?.click();
  }, [autoStart]);

  async function start(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // so choosing the same file again still fires
    if (!file) return;

    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      const photo = await resizeImage(file);
      if (controller.signal.aborted) return;
      const preview = URL.createObjectURL(photo);
      setState({ status: 'working', preview });
      const result = await identifyPlant(photo, controller.signal);
      if (!controller.signal.aborted) {
        onPhoto?.(photo);
        if (result.candidates.length > 0) {
          setState({ status: 'idle' });
          onIdentified(result);
        } else {
          setState({ status: 'done', result, preview });
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) setState({ status: 'error', message: errorMessage(error) });
    }
  }

  function cancel() {
    abort.current?.abort();
    setState({ status: 'idle' });
  }

  const busy = state.status === 'working';
  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-background p-3">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Photo to identify"
        onChange={(event) => void start(event)}
      />
      <Button ref={button} type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        Identify from photo
      </Button>
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        Our AI assistant will identify your plant.
        <IdentifyHowItWorks />
      </p>
      {state.status === 'working' && <IdentifyingScreen open preview={state.preview} onCancel={cancel} />}

      {state.status === 'error' && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {state.status === 'done' && (
        <div className="grid gap-3">
          {/* What the answer refers to. */}
          <img src={state.preview} alt="Your photo" className="h-44 w-full rounded-lg object-cover" />
          <NoMatch result={state.result} />
        </div>
      )}
    </div>
  );
}

// "Not a plant" and "could not tell which": no candidates, so no result sheet.
function NoMatch({ result }: { result: IdentificationResult }) {
  const lead = result.isPlant ? 'This looks like a plant, but I could not tell which.' : 'This does not look like a plant.';
  return (
    <Alert>
      <AlertDescription>
        {lead} {result.note} {result.isPlant ? 'Type the species below.' : 'Try another photo.'}
      </AlertDescription>
    </Alert>
  );
}
