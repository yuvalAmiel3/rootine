import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { Viewfinder } from '@/components/brand/viewfinder';

// The full-screen view while the photo is being identified: the user's own photo fills the screen,
// with the viewfinder corners and a scan line over it, a round Cancel button top-left, and a light
// sheet at the bottom with three dots, the heading and a line that changes every couple of seconds.
// It is a modal dialog (a real one: focus stays inside, Esc and the Cancel button both cancel, the
// page behind does not scroll or get read out). Focus starts on the Cancel button, the only button.
// Under prefers-reduced-motion nothing moves: no scan line, the dots just appear, and the first
// line stays.
const LINES = ['Finding the leaves…', 'Matching the species…', 'Checking how it looks…'];
const LINE_MS = 2200;

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useCyclingLine(lines: readonly string[]) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reducedMotion() || lines.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % lines.length), LINE_MS);
    return () => clearInterval(timer);
  }, [lines]);
  return lines[index];
}

// One warn dot and two ok dots, popping in one after the other (the delays are written out so
// Tailwind sees the class names).
const DOTS = ['bg-warn delay-0', 'bg-ok delay-150', 'bg-ok delay-300'];

export function IdentifyingScreen({
  open,
  preview,
  onCancel,
  title = 'Looking closely',
  lines = LINES,
}: {
  open: boolean;
  preview: string;
  /** Leave it out once cancelling can no longer undo anything: then there is no Cancel button. */
  onCancel?: () => void;
  title?: string;
  /** The changing lines under the title; none for a title that says it all. */
  lines?: readonly string[];
}) {
  const line = useCyclingLine(lines);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onCancel?.()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content {...(line ? {} : { 'aria-describedby': undefined })} className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-night outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none">
          {/* The photo, as it is: decorative, since the heading says what is happening. */}
          <img
            src={preview}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 size-full object-cover"
          />
          {/* A light shade under the Cancel button, so it reads on any photo. */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-night/50 to-transparent"
          />

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel"
              className="absolute top-[calc(env(safe-area-inset-top)+1rem)] left-4 z-10 flex size-tap items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          )}

          {/* The frame covers the photo above the sheet: 28px at the sides, clear of the shade on top. */}
          <div className="relative flex-1">
            <div className="absolute inset-x-7 top-[calc(env(safe-area-inset-top)+5rem)] bottom-6">
              <Viewfinder className="vf-band [--vf-color:var(--on-photo)] [--vf-corner:2.75rem] [--vf-h:100%] [--vf-radius:1.125rem] [--vf-scan:var(--scan)] [--vf-w:100%] [--vf-weight:4px]" />
            </div>
          </div>

          <div className="relative flex min-h-50 flex-col items-center gap-3 rounded-t-sheet bg-background px-screen pt-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-center">
            <div aria-hidden="true" className="flex gap-2">
              {DOTS.map((classes) => (
                <span
                  key={classes}
                  className={`size-2.5 animate-in rounded-full duration-300 fill-mode-both zoom-in-0 fade-in-0 motion-reduce:animate-none ${classes}`}
                />
              ))}
            </div>
            <DialogPrimitive.Title className="text-[1.625rem] leading-tight font-extrabold tracking-tight">
              {title}
            </DialogPrimitive.Title>
            {line && (
              <DialogPrimitive.Description
                key={line}
                className="text-base text-muted-foreground animate-in fade-in-0 motion-reduce:animate-none"
              >
                {line}
              </DialogPrimitive.Description>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
