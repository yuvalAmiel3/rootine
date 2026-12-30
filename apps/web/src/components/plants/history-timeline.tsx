import type { HistoryEntry } from '@rootine/shared';
import type { ReactElement } from 'react';
import { entryCopy, whenLabel } from '@/lib/history-copy';

// Styling (screen-15): each item is a white card with the photo and what the scan found. The "when" label
// sits above the card, and the rail (a dot per photo in the tone of its scan, joined by a line) is drawn
// with the item's ::before (dot) and ::after (line), so the markup stays one <li> per photo.
export function HistoryTimeline({
  items,
  now,
}: {
  items: HistoryEntry[];
  now: Date;
}): ReactElement | null {
  if (!items.length) {
    return null;
  }

  return (
    <ol aria-label="History" className="pb-4">
      {items.map((entry) => {
        const label = whenLabel(entry.photo.takenAt, now);
        const copy = entryCopy(entry.scan);

        return (
          <li
            key={entry.photo.id}
            data-tone={copy.tone}
            className="group relative mt-8 ml-10 grid grid-cols-[4.75rem_1fr] items-start gap-x-3 rounded-[1.25rem] border border-border bg-card p-2.5 before:absolute before:top-3.5 before:-left-[33px] before:z-10 before:size-3.5 before:rounded-full before:shadow-[0_0_0_4px_var(--background)] data-[tone=ok]:before:bg-ok data-[tone=quiet]:before:bg-neutral data-[tone=warn]:before:bg-warn after:absolute after:-top-[33px] after:-bottom-px after:-left-[27px] after:w-0.5 after:bg-border first:after:top-5 last:after:bottom-auto last:after:h-[54px] only:after:hidden"
          >
            <img
              src={entry.photo.url}
              alt={`Photo from ${label.toLowerCase()}`}
              className="row-span-2 h-23 w-19 rounded-[0.875rem] object-cover group-data-[tone=warn]:saturate-[0.6] group-data-[tone=warn]:sepia-[0.2]"
            />
            <span className="absolute -top-5 left-0 font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground">
              {label}
            </span>
            <p className="pt-1 text-[0.9375rem] font-bold">{copy.title}</p>
            {copy.detail && (
              <p className="text-[0.8125rem] leading-snug text-muted-foreground">{copy.detail}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
