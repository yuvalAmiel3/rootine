import type { IdentificationCandidate } from '@rootine/shared';
import { Check, Leaf } from 'lucide-react';
import { useState } from 'react';
import { BackButton } from '@/components/layout/back-button';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// "Which one is it?": shown instead of the result sheet when the app should not choose for the user
// (see isUncertainMatch). The user's photo on top, the candidates as one choice (radio cards), a
// button that stays disabled until one is picked, and "None of these, I'll type it".
// Nothing is chosen at first, so the species stays empty until the user picks.
export function IdentifyPick({
  photoUrl,
  candidates,
  onContinue,
  onTypeIt,
}: {
  photoUrl: string;
  candidates: IdentificationCandidate[];
  /** The user picked a match: go on to the result sheet with it. */
  onContinue: (index: number) => void;
  /** "None of these": go on to the plain form and type the species. */
  onTypeIt: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);

  return (
    <div>
      <div className="relative">
        <img src={photoUrl} alt="Your photo" className="h-56 w-full object-cover" />
        <BackButton className="absolute top-[calc(env(safe-area-inset-top)+1rem)] left-4" />
      </div>

      <div className="relative -mt-7 grid gap-4 rounded-t-sheet bg-background px-screen pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div className="grid justify-items-start gap-2">
          <span className="rounded-md bg-accent px-2 py-1 font-mono text-[0.625rem] font-semibold tracking-widest text-accent-foreground uppercase">
            Not sure which one
          </span>
          <h1 className="text-3xl leading-none font-extrabold tracking-tight">Which one is it?</h1>
          <p className="text-sm text-muted-foreground">These look alike. Pick the one that matches yours.</p>
        </div>

        <div role="radiogroup" aria-label="Possible matches" className="grid gap-2">
          {candidates.map((candidate, index) => (
            <label
              key={`${candidate.commonName}-${candidate.scientificName ?? ''}`}
              className={cn(
                'flex min-h-tap cursor-pointer items-center gap-3 rounded-2xl border bg-card p-2 pr-3.5',
                'has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background',
                picked === index ? 'border-ok' : 'border-border',
              )}
            >
              <input
                type="radio"
                name="match"
                className="sr-only"
                checked={picked === index}
                onChange={() => setPicked(index)}
              />
              <span
                aria-hidden="true"
                className="flex size-[3.25rem] shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground"
              >
                <Leaf className="size-6" />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-bold [overflow-wrap:anywhere]">{candidate.commonName}</span>
                {candidate.scientificName && (
                  <span className="text-sm text-muted-foreground italic [overflow-wrap:anywhere]">
                    {candidate.scientificName}
                  </span>
                )}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-[1.375rem] shrink-0 items-center justify-center rounded-full border-2',
                  picked === index ? 'border-ok bg-ok text-background' : 'border-neutral',
                )}
              >
                {picked === index && <Check className="size-3.5" strokeWidth={3} />}
              </span>
            </label>
          ))}
        </div>

        <button
          type="button"
          onClick={onTypeIt}
          className="tap-expand w-fit text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          None of these, I'll type it
        </button>

        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-10 [&>button]:w-full">
          <Button type="button" size="lg" disabled={picked === null} onClick={() => picked !== null && onContinue(picked)}>
            {picked === null ? 'Pick one to continue' : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );
}
