import type { IdentificationResult } from '@rootine/shared';
import { Camera, CircleAlert, Image as ImageIcon, Moon } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { identifyPlant } from '@/lib/identify-api';
import { problemFor, type Problem } from '@/lib/identify-problem';
import { resizeImage } from '@/lib/resize-image';
import { IdentifyHowItWorks } from './identify-how-it-works';
import { IdentifyProblem } from './identify-problem';
import { IdentifyingScreen } from './identifying-screen';

type State =
  | { status: 'idle' }
  | { status: 'working'; preview: string }
  // The answer had no candidates: not a plant, or a plant it could not name.
  | { status: 'no-candidates'; isPlant: boolean; preview: string }
  | { status: 'problem'; problem: Problem };

// "Identify from photo" for the add-plant form. The photo is shrunk in the browser, sent to the API
// and shown full screen with the scan animation (IdentifyingScreen) while the model works. When
// there are candidates they go to the form with onIdentified (it shows the result sheet). Anything
// else is a full-screen problem view (IdentifyProblem): "We couldn't find a plant here" and "We can
// see a plant, but not which one" (no candidates), "Our AI is taking a short break" (a limit or the
// AI is off) and "Something went wrong" (timeout, network, unreadable answer). "Try again" sends the
// same photo again, and only when it can work (see problemFor). Every view has a way to the form to
// type the species. Nothing is saved here: onPhoto hands the photo to the form, which uploads it
// only when the plant is added.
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
  /**
   * The (shrunk) photo, once it has been identified, so the form can save it with the plant, and the
   * id of the analysis the server saved for that scan (missing if saving it failed). They come
   * together so the id can never belong to another photo. Called even when there are no candidates.
   */
  onPhoto?: (photo: Blob, analysisId?: string) => void;
  autoStart?: boolean;
}) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  // The shrunk photo of the last try, so "Try again" does not need the file again.
  const lastPhoto = useRef<Blob | null>(null);
  const abort = useRef<AbortController | null>(null);
  const preview = state.status === 'working' || state.status === 'no-candidates' ? state.preview : null;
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

  async function run(source: { file: File } | { photo: Blob }) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      let photo: Blob;
      if ('file' in source) {
        photo = await resizeImage(source.file);
        if (controller.signal.aborted) return;
        lastPhoto.current = photo;
      } else {
        photo = source.photo;
      }
      const preview = URL.createObjectURL(photo);
      setState({ status: 'working', preview });
      const result = await identifyPlant(photo, controller.signal);
      if (!controller.signal.aborted) {
        onPhoto?.(photo, result.analysisId);
        if (result.candidates.length > 0) {
          setState({ status: 'idle' });
          onIdentified(result);
        } else {
          setState({ status: 'no-candidates', isPlant: result.isPlant, preview });
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) setState({ status: 'problem', problem: problemFor(error) });
    }
  }

  function start(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // so choosing the same file again still fires
    if (file) void run({ file });
  }

  function tryAgain() {
    if (lastPhoto.current) void run({ photo: lastPhoto.current });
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
        onChange={start}
      />
      {/* "Take another photo" on the problem views: asks phones for the camera. */}
      <input
        ref={cameraInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label="Take a photo"
        onChange={start}
      />
      <Button ref={button} type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        Identify from photo
      </Button>
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        Our AI assistant will identify your plant.
        <IdentifyHowItWorks />
      </p>
      {state.status === 'working' && <IdentifyingScreen open preview={state.preview} onCancel={cancel} />}

      {state.status === 'no-candidates' && (
        <IdentifyProblem
          photoUrl={state.preview}
          heading={state.isPlant ? 'We can see a plant, but not which one' : "We couldn't find a plant here"}
          body={
            state.isPlant
              ? 'Try a closer photo of one leaf, in daylight.'
              : 'Try again with the whole plant in the frame and some daylight. Close-ups of one leaf work too.'
          }
          primary={{
            label: 'Take another photo',
            icon: <Camera aria-hidden="true" />,
            onClick: () => cameraInput.current?.click(),
          }}
          secondary={{
            label: 'Choose from your photos',
            icon: <ImageIcon aria-hidden="true" />,
            onClick: () => input.current?.click(),
          }}
          typeItLabel="Type the species instead"
          onDismiss={() => setState({ status: 'idle' })}
        />
      )}
      {state.status === 'problem' && (
        <ProblemView
          problem={state.problem}
          onTryAgain={tryAgain}
          onChoosePhoto={() => input.current?.click()}
          onDismiss={() => setState({ status: 'idle' })}
        />
      )}
    </div>
  );
}

// The problem views that are not about what the photo shows. The main button is the one that can
// help: "Try again" when it can work, else choosing another photo, else typing the species.
function ProblemView({
  problem,
  onTryAgain,
  onChoosePhoto,
  onDismiss,
}: {
  problem: Problem;
  onTryAgain: () => void;
  onChoosePhoto: () => void;
  onDismiss: () => void;
}) {
  const typeIt = { label: 'Type the species', onClick: onDismiss };
  const main = problem.canRetry
    ? { label: 'Try again', onClick: onTryAgain }
    : problem.kind === 'unreadable'
      ? { label: 'Choose another photo', icon: <ImageIcon aria-hidden="true" />, onClick: onChoosePhoto }
      : typeIt;
  return (
    <IdentifyProblem
      icon={problem.kind === 'busy' ? <Moon aria-hidden="true" className="size-10" strokeWidth={1.8} /> : <CircleAlert aria-hidden="true" className="size-10" strokeWidth={1.8} />}
      heading={problem.heading}
      body={problem.body}
      primary={main}
      secondary={main === typeIt ? undefined : typeIt}
      onDismiss={onDismiss}
    />
  );
}
