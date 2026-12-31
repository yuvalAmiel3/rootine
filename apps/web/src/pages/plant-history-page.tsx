import { plantDisplayName, type Plant, type PlantHistoryResponse } from '@rootine/shared';
import { RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { HistoryPair, SinglePhoto } from '@/components/plants/history-pair';
import { HistoryTimeline } from '@/components/plants/history-timeline';
import { PhotoRow } from '@/components/plants/photo-row';
import { useTakePhoto } from '@/components/plants/take-photo';
import { TakePhotoButton } from '@/components/plants/take-photo-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { confirmCopy, statusCopy } from '@/lib/history-copy';
import { defaultThenId, historyPhotos } from '@/lib/history-view';
import { usePlant, usePlantHistory } from '@/lib/plants';
import { useReplay } from '@/lib/use-replay';
import { cn } from '@/lib/utils';

const headline = 'text-4xl leading-none font-bold tracking-tight';
const eyebrow = 'font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase';

// The plant's photos over time (docs/mockups/history-prototype.html): then and now side by side, a
// replay, every photo in a row and the timeline. Each reading is one photo's own scan: the model never
// compared the photos, so nothing here says what changed between them.
function HistoryView({
  plantId,
  plant,
  history,
  now,
  onTakePhoto,
}: {
  plantId: string;
  plant?: Plant;
  history: PlantHistoryResponse;
  now: Date;
  onTakePhoto: () => void;
}) {
  const photos = historyPhotos(history.items);
  const name = plant ? plantDisplayName(plant) : 'Your plant';
  const newest = photos[photos.length - 1]!;
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const thenId = picked !== newest.id && photos.some((p) => p.id === picked) ? picked : defaultThenId(photos, history.compare);
  const then = photos.find((photo) => photo.id === thenId);
  const replay = useReplay(plantId, photos);
  const copy = statusCopy(history, name);
  const count = `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`;
  const hasRow = photos.length >= 3;

  return (
    <>
      <div className="grid gap-2">
        <span className={eyebrow}>{plant ? `${plant.speciesLabel} · ${count}` : count}</span>
        <h1 className={headline}>{copy?.title ?? (then ? 'History' : 'First photo')}</h1>
        {copy && <p className="text-[0.9375rem] text-muted-foreground [overflow-wrap:anywhere]">{copy.detail}</p>}
      </div>

      {then ? (
        <div className="grid gap-1.5 pt-2">
          <HistoryPair name={name} photos={photos} then={then} newest={newest} frame={replay.frame} ended={replay.ended} now={now} />
          <div className="flex min-h-tap items-center justify-between gap-3">
            <span className="text-[0.8125rem] text-muted-foreground">Each photo read on its own.</span>
            {replay.available && (
              <button
                type="button"
                onClick={() => {
                  if (!replay.playing) replay.play();
                }}
                className="inline-flex h-tap shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Replay
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-3 pt-2">
          <SinglePhoto name={name} photo={newest} now={now} />
          <section className="grid gap-0.5 rounded-[1.25rem] border border-border bg-card px-4 py-3.5">
            <p className="text-[0.9375rem] font-bold">Add a second photo in about a week.</p>
            <p className="text-[0.8125rem] text-muted-foreground">Then you'll see the two side by side.</p>
            <div className="pt-2.5">
              <TakePhotoButton onClick={onTakePhoto} />
            </div>
          </section>
        </div>
      )}

      {history.status === 'looking_better' && history.confirmAfter && (
        <p className="rounded-[1.25rem] border border-border bg-card px-4 py-3.5 text-sm">
          {confirmCopy(history.confirmAfter, now)}
        </p>
      )}

      {hasRow && then && (
        <div className="grid gap-1">
          <span className={eyebrow}>All photos</span>
          <PhotoRow
            photos={photos}
            thenId={then.id}
            playingId={replay.frame?.id ?? null}
            now={now}
            onPick={(id) => {
              if (!replay.playing) setPicked(id);
            }}
          />
        </div>
      )}
      {then && (
        <p className="text-[0.8125rem] text-muted-foreground">
          {hasRow && 'Tap a photo to see it next to today. '}Hold today's photo to see before.
        </p>
      )}

      <div>
        <HistoryTimeline items={showAll ? history.items : history.items.slice(0, 2)} now={now} />
        {!showAll && history.items.length > 2 && (
          <Button type="button" variant="outline" className="h-12.5 w-full rounded-full" onClick={() => setShowAll(true)}>
            Show all {history.items.length} photos
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Each photo is read by AI on its own. Angle and light can change what it sees.
      </p>
    </>
  );
}

export function PlantHistoryPage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const history = usePlantHistory(id);
  // One moment for "3 weeks ago" and the dates, fixed while the page is open.
  const [now] = useState(() => new Date());

  const notFound =
    history.error instanceof ApiError && (history.error.status === 404 || history.error.status === 400);
  const takePhoto = useTakePhoto(id, history.data?.items[0]?.photo.url);
  const arrived = (useLocation().state as { unread?: boolean } | null)?.unread;
  const unread = takePhoto.unread ?? arrived;
  // With one photo the button is in the card that asks for a second one.
  const pinned = history.data !== undefined && history.data.items.length !== 1;
  // Before there is a history to say something about, the page is simply called "History".
  const plain = (children: ReactNode) => (
    <>
      <h1 className={headline}>History</h1>
      {children}
    </>
  );

  return (
    <div
      className={cn(
        'mx-auto min-h-screen w-full max-w-md px-screen',
        pinned ? 'pb-[calc(6.5rem+env(safe-area-inset-bottom))]' : 'pb-[calc(2rem+env(safe-area-inset-bottom))]',
      )}
    >
      <div className="flex items-center justify-between pt-[calc(env(safe-area-inset-top)+1rem)]">
        <BackButton className="border border-border bg-card" fallback={`/plants/${id}`} />
        <span className={eyebrow}>
          <bdi>{plant.data ? plantDisplayName(plant.data) : ''}</bdi>
        </span>
        <span className="w-tap" aria-hidden="true" />
      </div>

      <main className="grid grid-cols-1 gap-3 pt-4">
        {unread && (
          <p role="status" className="rounded-[1.25rem] border border-border bg-card px-4 py-3 text-sm">
            We couldn't read this photo this time. It's saved.
          </p>
        )}
        {history.isPending &&
          plain(
            <div role="status" aria-label="Loading the history" className="grid animate-pulse gap-3 pt-3">
              <div className="h-4 w-1/2 rounded bg-muted" />
              <div className="h-65.5 rounded-3xl bg-muted" />
              <div className="h-24 rounded-[1.25rem] bg-muted" />
            </div>,
          )}
        {history.isError &&
          plain(
            notFound ? (
              <div className="grid gap-2 pt-3">
                <p className="font-semibold">Plant not found</p>
                <Link to="/" className="text-primary underline-offset-4 hover:underline">
                  Back to your plants
                </Link>
              </div>
            ) : (
              <div className="grid gap-3 pt-3">
                <Alert variant="destructive">
                  <AlertDescription>Could not load the history. Please try again.</AlertDescription>
                </Alert>
                <Button type="button" onClick={() => void history.refetch()}>
                  Retry
                </Button>
              </div>
            ),
          )}
        {history.data &&
          (history.data.items.length === 0 ? (
            plain(<p className="pt-3 text-sm text-muted-foreground">No photos of this plant yet.</p>)
          ) : (
            <HistoryView key={id} plantId={id} plant={plant.data} history={history.data} now={now} onTakePhoto={takePhoto.open} />
          ))}
      </main>
      {pinned && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-linear-to-t from-background from-60% to-transparent px-screen pt-8 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <div className="pointer-events-auto mx-auto max-w-md">
            <TakePhotoButton onClick={takePhoto.open} />
          </div>
        </div>
      )}
      {takePhoto.screens}
    </div>
  );
}
