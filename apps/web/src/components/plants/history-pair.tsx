import { useId, useState, type ComponentProps, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { dateLabel, type HistoryPhoto } from '@/lib/history-view';
import { cn } from '@/lib/utils';

// The photos of the History screen: THEN and NOW side by side, or one big photo. Each shows its own
// reading and nothing compares them. No filter on any photo, ever.

const ring = { ok: 'border-ok', warn: 'border-warn', quiet: 'border-neutral' } as const;
const dot = { ok: 'bg-ok', warn: 'bg-warn', quiet: 'border-[1.5px] border-dashed border-neutral' } as const;

interface FrameProps extends ComponentProps<'div'> {
  photo: HistoryPhoto;
  chip: string;
  chipId?: string;
  pillId?: string;
  /** The dark frame of the "before" view. */
  dark?: boolean;
  popping?: boolean;
  /** The image layers. */
  children: ReactNode;
}

function Frame({ photo, chip, chipId, pillId, dark, popping, className, children, ...props }: FrameProps) {
  return (
    <div className={cn('relative h-65.5 overflow-hidden rounded-3xl bg-muted select-none', className)} {...props}>
      {children}
      <span
        aria-hidden="true"
        data-testid="ring"
        className={cn(
          'pointer-events-none absolute inset-0 rounded-3xl border-3 transition-colors duration-300 motion-reduce:transition-none',
          dark ? 'border-foreground' : ring[photo.tone],
        )}
      />
      <span
        id={chipId}
        className="absolute top-2.5 left-2.5 rounded-lg bg-white/95 px-2 py-1 font-mono text-[0.6875rem] font-semibold tracking-widest"
      >
        {chip}
      </span>
      <span
        // A new pill for a new photo, so the pop plays again. Prefixed: the THEN image is a sibling keyed by the id.
        key={`pill-${photo.id}`}
        id={pillId}
        className={cn(
          'absolute bottom-2.5 left-2.5 inline-flex h-6.5 items-center gap-1.5 rounded-full bg-white/95 px-2.5 text-xs font-semibold',
          popping && 'history-pop',
        )}
      >
        <i aria-hidden="true" className={cn('block size-2 shrink-0 rounded-full', dot[photo.tone])} />
        {photo.label}
      </span>
    </div>
  );
}

const imageClass = 'absolute inset-0 size-full object-cover object-[50%_85%]';

export function SinglePhoto({ name, photo, now }: { name: string; photo: HistoryPhoto; now: Date }) {
  const date = dateLabel(photo.takenAt, now);
  return (
    <Frame photo={photo} chip={date} className="h-100">
      <img src={photo.url} alt={`${name}, ${date}`} className={imageClass} />
    </Frame>
  );
}

interface PairProps {
  name: string;
  then: HistoryPhoto;
  newest: HistoryPhoto;
  /** The photo the replay is on, or null when it is not playing. */
  frame: HistoryPhoto | null;
  /** A replay has just ended on the newest photo. */
  ended: boolean;
  now: Date;
}

export function HistoryPair({ name, then, newest, frame, ended, now }: PairProps) {
  const id = useId();
  const [holding, setHolding] = useState(false);
  const playing = frame !== null;
  // Holding does nothing while the replay runs.
  const before = holding && !playing;
  const shown = frame ?? (before ? then : newest);
  const date = dateLabel(shown.takenAt, now);
  const chip = playing ? date : before ? `${date} · BEFORE` : `NOW · ${date}`;

  // Every photo the right tile can show is stacked there, so changing between them only changes
  // opacity: a short cross-fade, and nothing to load in the middle of a replay.
  const [layers, setLayers] = useState<HistoryPhoto[]>([]);
  const missing = [newest, then, shown].filter((photo) => !layers.some((layer) => layer.id === photo.id));
  if (missing.length > 0) {
    setLayers([...new Map([...layers, ...missing].map((photo) => [photo.id, photo])).values()]);
  }

  const hold = (event: PointerEvent<HTMLDivElement>) => {
    if (playing || event.button > 0) return;
    // The pointer stays ours until it is released, even if the finger slides off the tile.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setHolding(true);
  };
  const release = () => setHolding(false);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!playing) setHolding(true);
  };
  const onKeyUp = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === ' ' || event.key === 'Enter') release();
  };

  return (
    <div className="-mx-2 grid grid-cols-2 gap-1.5">
      <Frame photo={then} chip={`THEN · ${dateLabel(then.takenAt, now)}`}>
        <img
          key={then.id}
          src={then.url}
          alt={`${name}, ${dateLabel(then.takenAt, now)}`}
          className={cn(imageClass, 'history-fade')}
        />
      </Frame>
      <Frame
        photo={shown}
        chip={chip}
        chipId={`${id}-chip`}
        pillId={`${id}-pill`}
        dark={before}
        popping={playing}
        role="button"
        tabIndex={0}
        aria-label="Today's photo. Press and hold to see the photo on the left in its place."
        aria-describedby={`${id}-chip ${id}-pill`}
        onPointerDown={hold}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={release}
        onContextMenu={(event) => event.preventDefault()}
        // pan-y: a swipe that starts here still scrolls the page.
        className="touch-pan-y outline-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {layers.map((photo) => (
          <img
            key={photo.id}
            src={photo.url}
            alt=""
            draggable={false}
            data-shown={photo.id === shown.id || undefined}
            className={cn(
              imageClass,
              'transition-opacity duration-300 motion-reduce:transition-none',
              photo.id === shown.id ? 'opacity-100' : 'opacity-0',
              ended && photo.id === newest.id && !playing && 'history-zoom',
            )}
          />
        ))}
        {playing && <span key={frame.id} data-testid="scan" aria-hidden="true" className="history-scan" />}
      </Frame>
    </div>
  );
}
