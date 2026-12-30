import type { IdentifyResponse, PlantPhoto } from '@rootine/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Image as ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ApiError } from '@/lib/api';
import { identifyPlant } from '@/lib/identify-api';
import { uploadPhoto } from '@/lib/photos-api';
import { plantsKey } from '@/lib/plants';
import { addPlantPhoto } from '@/lib/plants-api';
import { resizeImage } from '@/lib/resize-image';
import { uploadOutcome } from '@/lib/upload-outcome';
import { IdentifyingScreen } from './identifying-screen';
import { TakePhotoFailed } from './take-photo-failed';

// One photo on its way. What already worked is kept, so "Try again" only repeats what failed and
// does not use up another reading.
interface Attempt {
  photo: Blob;
  scan?: IdentifyResponse;
  uploadId?: string;
}

type State =
  | { status: 'idle' }
  | { status: 'choosing' }
  | { status: 'working'; preview: string; saving: boolean }
  | { status: 'failed'; preview: string | undefined; error: unknown };

const NO_LINES: string[] = [];
const ACCEPT = 'image/jpeg,image/png,image/webp';

/**
 * "Take a new photo" of a plant: a sheet (camera or library), a reading screen while the photo is read
 * and saved, then the plant's History. Call `open` from any button and render `screens` once, somewhere
 * that stays on the page: the button may go away when the new photo arrives.
 *
 * `unread` is set when a photo taken on the History page was saved without a reading; from another
 * page it travels to History in the router state.
 */
export function useTakePhoto(plantId: string, lastPhotoUrl: string | undefined) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const [unread, setUnread] = useState<boolean>();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const attempt = useRef<Attempt | null>(null);
  const abort = useRef<AbortController | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const preview = state.status === 'working' || state.status === 'failed' ? state.preview : undefined;

  useEffect(() => (preview ? () => URL.revokeObjectURL(preview) : undefined), [preview]);
  useEffect(() => () => abort.current?.abort(), []);

  async function send(current: Attempt, signal: AbortSignal, preview: string) {
    setState({ status: 'working', preview, saving: false });
    const [scan, upload] = await Promise.allSettled([
      current.scan ? Promise.resolve(current.scan) : identifyPlant(current.photo, signal),
      current.uploadId ? Promise.resolve(current.uploadId) : uploadPhoto(current.photo),
    ]);
    if (signal.aborted) return;
    if (scan.status === 'fulfilled') current.scan = scan.value;

    let photo: PromiseSettledResult<PlantPhoto>;
    if (upload.status === 'rejected') {
      photo = upload;
    } else {
      current.uploadId = upload.value;
      setState({ status: 'working', preview, saving: true });
      // A scan can only be linked now, as the photo is added. One that found no plant is not sent.
      const found = current.scan?.isPlant ? current.scan.analysisId : undefined;
      [photo] = await Promise.allSettled([
        addPlantPhoto(plantId, { uploadId: upload.value, source: 'diary', ...(found && { analysis: { id: found } }) }),
      ]);
    }

    const outcome = uploadOutcome({ photo, scan });
    if (photo.status === 'rejected') {
      // A refused upload (used, expired) cannot be sent again: upload afresh next time.
      if (photo.reason instanceof ApiError && photo.reason.status >= 400 && photo.reason.status < 500) current.uploadId = undefined;
    }
    if (outcome === 'failed') {
      if (!signal.aborted) setState({ status: 'failed', preview, error: (photo as PromiseRejectedResult).reason });
      return;
    }

    // The photo is saved, even if the user has left: refresh first, so History opens with it and the
    // replay runs once, for the new photo.
    await queryClient.invalidateQueries({ queryKey: plantsKey, refetchType: 'all' });
    if (signal.aborted) return;
    attempt.current = null;
    setState({ status: 'idle' });
    const history = `/plants/${plantId}/history`;
    if (pathname === history) {
      setUnread(outcome === 'saved-unread');
      window.scrollTo(0, 0);
    } else {
      void navigate(history, { state: { unread: outcome === 'saved-unread' } });
    }
  }

  function retry() {
    const current = attempt.current;
    if (!current) return;
    abort.current = new AbortController();
    void send(current, abort.current.signal, URL.createObjectURL(current.photo));
  }

  async function start(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // so choosing the same file again still fires
    if (!file) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    attempt.current = null;
    let photo: Blob;
    try {
      photo = await resizeImage(file);
    } catch (error) {
      if (!controller.signal.aborted) setState({ status: 'failed', preview: undefined, error });
      return;
    }
    if (controller.signal.aborted) return;
    attempt.current = { photo };
    await send(attempt.current, controller.signal, URL.createObjectURL(photo));
  }

  const close = () => {
    abort.current?.abort();
    setState({ status: 'idle' });
  };
  const choose = (input: HTMLInputElement | null) => {
    setState({ status: 'idle' });
    input?.click();
  };

  const screens = (
    <>
      {/* Outside the sheet: the sheet closes while the phone's picker is still open. */}
      <input ref={camera} type="file" accept={ACCEPT} capture="environment" className="sr-only" tabIndex={-1} aria-label="New photo from the camera" onChange={(e) => void start(e)} />
      <input ref={library} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="New photo from the library" onChange={(e) => void start(e)} />

      <Sheet open={state.status === 'choosing'} onOpenChange={(open) => !open && close()}>
        <SheetContent side="bottom" showCloseButton={false} className="mx-auto w-full max-w-md rounded-t-sheet pb-[env(safe-area-inset-bottom)]">
          <SheetHeader className="flex-row items-center gap-3">
            {lastPhotoUrl && <img src={lastPhotoUrl} alt="Your last photo" className="h-18 w-15 shrink-0 rounded-[0.875rem] object-cover" />}
            <div className="grid gap-1">
              <SheetTitle className="text-lg">Take a new photo</SheetTitle>
              <SheetDescription>{lastPhotoUrl ? 'Try to match your last photo' : 'Get the whole plant in, in daylight'}</SheetDescription>
            </div>
          </SheetHeader>
          <div className="grid gap-2.5 px-4 pb-4">
            <Button type="button" size="lg" onClick={() => choose(camera.current)}>
              <Camera aria-hidden="true" />
              Camera
            </Button>
            <Button type="button" size="lg" variant="outline" onClick={() => choose(library.current)}>
              <ImageIcon aria-hidden="true" />
              Library
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {state.status === 'working' && (
        <IdentifyingScreen open preview={state.preview} title="Reading the photo…" lines={NO_LINES} onCancel={state.saving ? undefined : close} />
      )}
      {state.status === 'failed' && (
        <TakePhotoFailed preview={state.preview} error={state.error} onRetry={retry} onChoose={() => choose(library.current)} onBack={close} />
      )}
    </>
  );

  return { open: () => setState({ status: 'choosing' }), screens, unread };
}
