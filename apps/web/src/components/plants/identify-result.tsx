import type { IdentificationCandidate } from '@rootine/shared';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Viewfinder } from '@/components/brand/viewfinder';
import { BackButton } from '@/components/layout/back-button';
import { confidenceWord, matchLabel } from '@/lib/confidence';

// The screen after a photo was identified: the user's photo on top and a sheet over its lower
// edge with the best match (pill, name, scientific name), the form fields (children), the main
// button (action, sticky at the bottom while the sheet scrolls) and "Not it? See N other
// matches". Choosing another match swaps it in as the title; the old title joins the list.
// Nothing here saves anything: the fields and the button belong to the add form.
//
// When the title has scrolled away, a solid bar with a thumbnail and the name stays on top.
export function IdentifyResult({
  photoUrl,
  candidates,
  selected,
  onSelect,
  onTypeIt,
  photoNote,
  action,
  children,
}: {
  photoUrl: string;
  candidates: IdentificationCandidate[];
  selected: number;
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
        {/* The corners only (the scan line is for the Identifying screen), centred in the part of
            the photo that the sheet does not cover. The wrapper does the positioning: .splash-vf has
            its own position, which would win over a utility class on the viewfinder itself. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex items-center justify-center">
          <Viewfinder className="[--vf-color:#fff] [--vf-corner:2rem] [--vf-radius:0.875rem] [--vf-size:9rem] [--vf-weight:3px] [&_.splash-scan]:hidden" />
        </div>
      </div>

      <div className="relative -mt-6 grid gap-4 rounded-t-sheet bg-background px-screen pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          <Check className="size-3.5" aria-hidden="true" />
          {matchLabel(best.confidence)}
        </p>
        <div className="grid gap-1">
          <h1 ref={title} className="text-[1.75rem] leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere]">
            {best.commonName}
          </h1>
          {best.scientificName && <p className="text-muted-foreground italic">{best.scientificName}</p>}
        </div>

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
