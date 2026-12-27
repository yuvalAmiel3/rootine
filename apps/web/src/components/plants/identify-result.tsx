import type { IdentificationCandidate, PlantCondition } from '@rootine/shared';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackButton } from '@/components/layout/back-button';
import { confidenceWord, matchLabel } from '@/lib/confidence';
import { cn } from '@/lib/utils';
import { IdentifyCondition } from './identify-condition';

// The screen after a photo was identified: the user's photo on top and a sheet over its lower
// edge with the best match (pill, name, scientific name), what the photo shows about the plant's
// health (IdentifyCondition; it describes the photo, so it stays when another match is chosen), the form fields (children), the main
// button (action, sticky at the bottom while the sheet scrolls) and "Not it? See N other
// matches". Choosing another match swaps it in as the title; the old title joins the list.
// Nothing here saves anything: the fields and the button belong to the add form.
//
// When the title has scrolled away, a solid bar with a thumbnail and the name stays on top.
export function IdentifyResult({
  photoUrl,
  candidates,
  condition,
  selected,
  userPick = false,
  onSelect,
  onTypeIt,
  photoNote,
  action,
  children,
}: {
  photoUrl: string;
  candidates: IdentificationCandidate[];
  condition: PlantCondition;
  selected: number;
  /** The user chose this match (from "Which one is it?" or "Not it?"): the pill says so instead of rating it. */
  userPick?: boolean;
  onSelect: (index: number) => void;
  /** "None of these": go on to the plain form and type the species. */
  onTypeIt: () => void;
  photoNote: ReactNode;
  action: ReactNode;
  children: ReactNode;
}) {
  const best = candidates[selected]!;
  const others = candidates.map((candidate, index) => ({ candidate, index })).filter(({ index }) => index !== selected);
  const [showOthers, setShowOthers] = useState(false);

  const title = useRef<HTMLHeadingElement>(null);
  const [titleGone, setTitleGone] = useState(false);
  useEffect(() => {
    const el = title.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) =>
      setTitleGone(entry !== undefined && !entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div>
      {titleGone && (
        <div
          data-testid="mini-header"
          className="fixed inset-x-0 top-0 z-20 mx-auto flex max-w-md items-center gap-3 bg-card px-screen pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 shadow-sm"
        >
          <BackButton />
          <img src={photoUrl} alt="" className="size-10 shrink-0 rounded-xl object-cover" />
          <div className="grid min-w-0">
            <span className="truncate font-extrabold tracking-tight">{best.commonName}</span>
            {best.scientificName && (
              <span className="truncate text-xs text-muted-foreground italic">{best.scientificName}</span>
            )}
          </div>
        </div>
      )}

      <div className="relative">
        <img src={photoUrl} alt="Your photo" className="h-[44vh] max-h-[26rem] min-h-64 w-full object-cover" />
        <BackButton className="absolute top-[calc(env(safe-area-inset-top)+1rem)] left-4" />
      </div>

      <div className="relative -mt-6 grid gap-4 rounded-t-sheet bg-background px-screen pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <p
          className={cn(
            'inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
            // Green only when the model is fairly sure and the user did not choose: a green pill on a
            // weak guess would overclaim, and a match the user picked is theirs, not the model's.
            !userPick && best.confidence >= 0.5 ? 'bg-ok-soft text-ok-ink' : 'bg-accent text-accent-foreground',
          )}
        >
          <Check className="size-3.5" aria-hidden="true" />
          {userPick ? 'Your pick' : matchLabel(best.confidence)}
        </p>
        <div className="grid gap-1">
          <h1 ref={title} className="text-[1.75rem] leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere]">
            {best.commonName}
          </h1>
          {best.scientificName && <p className="text-muted-foreground italic">{best.scientificName}</p>}
        </div>

        <IdentifyCondition condition={condition} />

        {children}
        {photoNote}

        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-10 shadow-lg shadow-black/10 [&>button]:w-full">
          {action}
        </div>

        {others.length > 0 ? (
          <>
            <button
              type="button"
              aria-expanded={showOthers}
              onClick={() => setShowOthers((open) => !open)}
              className="tap-expand w-fit text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Not it? See {others.length} other {others.length === 1 ? 'match' : 'matches'}
            </button>
            {showOthers && (
              <div role="group" aria-label="Other matches" className="grid gap-2">
                {others.map(({ candidate, index }) => (
                  <button
                    key={`${candidate.commonName}-${candidate.scientificName ?? ''}`}
                    type="button"
                    onClick={() => {
                      onSelect(index);
                      setShowOthers(false);
                    }}
                    className="grid min-h-tap justify-items-start gap-0.5 rounded-2xl border border-border bg-card p-3 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="font-semibold">{candidate.commonName}</span>
                    {candidate.scientificName && (
                      <span className="text-sm text-muted-foreground italic">{candidate.scientificName}</span>
                    )}
                    <span className="mt-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                      {confidenceWord(candidate.confidence)}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onTypeIt}
                  className="tap-expand w-fit text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  None of these, I'll type it
                </button>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onTypeIt}
            className="tap-expand w-fit text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Not it? I'll type it
          </button>
        )}
      </div>
    </div>
  );
}
