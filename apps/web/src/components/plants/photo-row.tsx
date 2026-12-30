import { useLayoutEffect, useRef } from 'react';
import { dateLabel, type HistoryPhoto } from '@/lib/history-view';
import { cn } from '@/lib/utils';

const dot = { ok: 'border-ok bg-ok', warn: 'border-warn bg-warn', quiet: 'border-dashed border-neutral bg-card', unread: 'border-neutral bg-neutral' } as const;

interface Props {
  /** Oldest first. */
  photos: HistoryPhoto[];
  thenId: string;
  /** The photo the replay is on: the dots light up to it. Null when it is not playing. */
  playingId: string | null;
  now: Date;
  onPick: (id: string) => void;
}

// Every photo of the plant, oldest on the left. Tapping one puts it on the left of the pair; the
// newest is always on the right, so tapping it does nothing.
export function PhotoRow({ photos, thenId, playingId, now, onPick }: Props) {
  const row = useRef<HTMLUListElement>(null);
  const newestId = photos[photos.length - 1]!.id;
  const playingAt = photos.findIndex((photo) => photo.id === playingId);

  // With many photos the row scrolls sideways, and opens at today.
  useLayoutEffect(() => {
    if (row.current) row.current.scrollLeft = row.current.scrollWidth;
  }, [newestId]);

  return (
    <ul ref={row} aria-label="All photos" className="-mx-screen flex gap-2.5 overflow-x-auto px-screen py-1.5 [scrollbar-width:none]">
      {photos.map((photo, i) => {
        const mark = photo.id === thenId ? 'THEN' : photo.id === newestId ? 'NOW' : '';
        const date = dateLabel(photo.takenAt, now);
        const lit = playingAt < 0 || i <= playingAt;
        return (
          <li key={photo.id} className="shrink-0">
            <button
              type="button"
              aria-label={`${date}, ${photo.label}${mark ? `, ${mark}` : ''}`}
              aria-pressed={mark === 'THEN'}
              onClick={() => {
                if (photo.id !== newestId) onPick(photo.id);
              }}
              className="group flex w-15 flex-col items-center gap-1.5 outline-none"
            >
              <span className="h-3.5 font-mono text-[0.6875rem] font-semibold tracking-widest">{mark}</span>
              <img
                src={photo.url}
                alt=""
                className={cn(
                  'h-18 w-15 rounded-[0.875rem] object-cover object-[50%_85%] outline-[2.5px] outline-offset-2 group-focus-visible:ring-3 group-focus-visible:ring-ring',
                  mark ? 'outline-foreground outline-solid' : 'outline-transparent outline-solid',
                )}
              />
              <span
                aria-hidden="true"
                data-testid="dot"
                data-lit={lit || undefined}
                className={cn(
                  'size-2.5 rounded-full border-[1.5px] transition-transform duration-300 motion-reduce:transition-none',
                  lit ? dot[photo.tone] : 'border-border bg-card',
                  playingAt === i && 'scale-125',
                )}
              />
              <span
                className={cn(
                  'font-mono text-[0.6875rem] font-semibold tracking-wider whitespace-nowrap',
                  !mark && 'text-muted-foreground',
                )}
              >
                {date}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
