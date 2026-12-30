import { plantDisplayName } from '@rootine/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { HistoryTimeline } from '@/components/plants/history-timeline';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { comparePair } from '@/lib/compare-pair';
import { historySummary } from '@/lib/history-copy';
import { usePlant, usePlantHistory } from '@/lib/plants';

// Every photo of a plant, newest first, with what each scan found (screen-15). The "Add a new photo"
// bar of the mockup comes with the new-photo flow, not here.
export function PlantHistoryPage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const history = usePlantHistory(id);
  // The labels ("3 weeks ago") are worked out from one moment, fixed while the page is open.
  const [now] = useState(() => new Date());

  const notFound =
    history.error instanceof ApiError && (history.error.status === 404 || history.error.status === 400);

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-screen pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between pt-[calc(env(safe-area-inset-top)+1rem)]">
        <BackButton className="border border-border bg-card" fallback={`/plants/${id}`} />
        <span className="font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase">
          <bdi>{plant.data ? plantDisplayName(plant.data) : ''}</bdi>
        </span>
        <span className="w-tap" aria-hidden="true" />
      </div>

      <main className="grid gap-2 pt-4">
        <h1 className="text-4xl leading-none font-bold tracking-tight">History</h1>
        {history.isPending && (
          <div role="status" aria-label="Loading the history" className="grid animate-pulse gap-3 pt-3">
            <div className="h-4 w-1/2 rounded bg-muted" />
            <div className="h-24 rounded-[1.25rem] bg-muted" />
            <div className="h-24 rounded-[1.25rem] bg-muted" />
          </div>
        )}
        {history.isError &&
          (notFound ? (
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
          ))}
        {history.data && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{historySummary(history.data)}</p>
              {/* Only when the rule says two of the photos can be compared. */}
              {comparePair(history.data) && (
                <Link
                  to={`/plants/${id}/compare`}
                  className="inline-flex h-9 shrink-0 items-center rounded-full border border-border bg-card px-3.5 text-[0.8125rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Compare
                </Link>
              )}
            </div>
            {history.data.items.length === 0 ? (
              <p className="pt-6 text-sm text-muted-foreground">No photos of this plant yet.</p>
            ) : (
              <HistoryTimeline items={history.data.items} now={now} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
