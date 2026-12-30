import { plantDisplayName } from '@rootine/shared';
import { Check, Eye } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { CompareSlider } from '@/components/plants/compare-slider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { comparePair } from '@/lib/compare-pair';
import { compareLine, entryCopy, statusCopy, whenLabel } from '@/lib/history-copy';
import { usePlant, usePlantHistory } from '@/lib/plants';
import { cn } from '@/lib/utils';

// An older photo and a newer one side by side (screen-16). It opens from the plant page and from the
// history page, and only when the rule in @rootine/shared says the pair can be compared, so it has only
// "Close". The headline is the plant page's own ("Recovered in 3 weeks"). The two lines under the photo
// are what each photo's own scan found: the model never compared the photos, so nothing here says what
// changed between them.
export function PlantComparePage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const history = usePlantHistory(id);
  const [now] = useState(() => new Date());

  const pair = history.data ? comparePair(history.data) : null;
  const name = plant.data ? plantDisplayName(plant.data) : '';
  const headline = history.data ? statusCopy(history.data, name) : null;
  const notFound =
    history.error instanceof ApiError && (history.error.status === 404 || history.error.status === 400);

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-screen pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between pt-[calc(env(safe-area-inset-top)+1rem)]">
        <BackButton variant="close" className="border border-border bg-card" fallback={`/plants/${id}`} />
        <span className="font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase">
          Compare · <bdi>{name}</bdi>
        </span>
        <span className="w-tap" aria-hidden="true" />
      </div>

      <main className="grid gap-4 pt-4">
        {history.isPending && (
          <div role="status" aria-label="Loading the comparison" className="grid animate-pulse gap-3">
            <div className="h-8 w-2/3 rounded bg-muted" />
            <div className="h-82.5 rounded-card bg-muted" />
          </div>
        )}
        {history.isError &&
          (notFound ? (
            <div className="grid gap-2">
              <h1 className="text-2xl font-bold">Plant not found</h1>
              <Link to="/" className="text-primary underline-offset-4 hover:underline">
                Back to your plants
              </Link>
            </div>
          ) : (
            <div className="grid gap-3">
              <Alert variant="destructive">
                <AlertDescription>Could not load the photos. Please try again.</AlertDescription>
              </Alert>
              <Button type="button" onClick={() => void history.refetch()}>
                Retry
              </Button>
            </div>
          ))}
        {history.data && !pair && (
          // Reached by a typed address or an old link: nothing links here when there is no pair.
          <div className="grid gap-2">
            <h1 className="text-2xl font-bold">Nothing to compare yet</h1>
            <p className="text-sm text-muted-foreground">Two photos with a clear view of the leaves are needed.</p>
            <Link to={`/plants/${id}`} className="text-primary underline-offset-4 hover:underline">
              Back to {name || 'the plant'}
            </Link>
          </div>
        )}
        {pair && headline && (
          <>
            <div className="grid gap-1.5">
              <h1 className="text-[2rem] leading-none font-bold tracking-tight">{headline.title}</h1>
              <p className="text-[0.9375rem] text-muted-foreground">{headline.detail}</p>
            </div>
            <CompareSlider
              before={{
                url: pair.before.photo.url,
                alt: `${name} ${whenLabel(pair.before.photo.takenAt, now).toLowerCase()}`,
                label: whenLabel(pair.before.photo.takenAt, now),
              }}
              after={{
                url: pair.after.photo.url,
                alt: `${name} ${whenLabel(pair.after.photo.takenAt, now).toLowerCase()}`,
                label: whenLabel(pair.after.photo.takenAt, now),
              }}
              dimBefore={entryCopy(pair.before.scan).tone === 'warn'}
            />
            <ul className="grid gap-2.5">
              {[pair.before, pair.after].map((entry) => {
                const warn = entryCopy(entry.scan).tone === 'warn';
                const Icon = warn ? Eye : Check;
                return (
                  <li key={entry.photo.id} className="flex items-center gap-2.5 text-[0.9375rem] font-semibold">
                    <Icon className={cn('size-4 shrink-0', warn ? 'text-warn' : 'text-ok')} aria-hidden="true" />
                    {compareLine(entry, now)}
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted-foreground">Health read by AI. Angle and light can change what it sees.</p>
          </>
        )}
      </main>
    </div>
  );
}
