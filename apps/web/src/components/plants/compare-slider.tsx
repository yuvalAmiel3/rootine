import { MoveHorizontal } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dividerPercent } from '@/lib/divider-percent';
import { cn } from '@/lib/utils';

interface Side {
  url: string;
  alt: string;
  /** "3 WEEKS AGO", "TODAY". */
  label: string;
}

const STEP = 5;

// One frame with two photos: the older on the left, the newer on the right, and a divider the user
// drags (a finger, a mouse or a pen) to see more of one or the other. The handle is a slider for the
// keyboard and for screen readers: the arrows move it by 5%, Home and End put it on one side.
export function CompareSlider({ before, after, dimBefore = false }: { before: Side; after: Side; dimBefore?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [percent, setPercent] = useState(50);
  const [dragging, setDragging] = useState(false);

  const moveTo = (clientX: number) => {
    const box = frame.current?.getBoundingClientRect();
    if (box) setPercent(dividerPercent(clientX, box.left, box.width));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // The pointer stays ours until it is released, even when it leaves the frame while dragging.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
    moveTo(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging) moveTo(event.clientX);
  };
  const stopDragging = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setDragging(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = {
      ArrowLeft: percent - STEP,
      ArrowDown: percent - STEP,
      ArrowRight: percent + STEP,
      ArrowUp: percent + STEP,
      Home: 0,
      End: 100,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPercent(Math.min(100, Math.max(0, next)));
  };

  return (
    <div
      ref={frame}
      data-testid="compare-frame"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      // touch-none: a drag along the frame moves the divider instead of scrolling the page.
      className="relative h-82.5 w-full touch-none overflow-hidden rounded-card select-none"
    >
      <img src={after.url} alt={after.alt} draggable={false} className="absolute inset-0 size-full object-cover" />
      {/* The older photo is the same size, cut off at the divider, so both stay lined up. */}
      <img
        src={before.url}
        alt={before.alt}
        draggable={false}
        style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        className={cn('absolute inset-0 size-full object-cover', dimBefore && 'saturate-[0.6] sepia-[0.2]')}
      />
      <div aria-hidden="true" style={{ left: `${percent}%` }} className="absolute inset-y-0 -ml-px w-0.5 bg-white" />
      <button
        type="button"
        role="slider"
        aria-label="Drag to compare"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-valuetext={`${Math.round(percent)}% of the older photo, ${before.label.toLowerCase()}`}
        onKeyDown={onKeyDown}
        style={{ left: `${percent}%` }}
        className="absolute top-1/2 -mt-5.5 -ml-5.5 flex size-11 cursor-ew-resize items-center justify-center rounded-full bg-white text-foreground shadow-[0_6px_16px_rgb(0_0_0/0.25)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <MoveHorizontal className="size-5" aria-hidden="true" />
      </button>
      <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg bg-white/90 px-2 py-1 font-mono text-[0.6875rem] font-semibold tracking-widest">
        {before.label}
      </span>
      <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-lg bg-white/90 px-2 py-1 font-mono text-[0.6875rem] font-semibold tracking-widest">
        {after.label}
      </span>
    </div>
  );
}
