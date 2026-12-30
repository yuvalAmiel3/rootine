import { Check, ChevronRight, Eye } from 'lucide-react';
import { Link } from 'react-router';
import { statusCopy } from '@/lib/history-copy';
import { cn } from '@/lib/utils';

// The card under the plant's photo: "Recovered in 3 weeks", "Steady" or "Needs a look". The text and
// the choice come from the shared rules and lib/history-copy; nothing here comes from the model.
// With `to` the whole card is a link (to the compare screen); without it, a plain card.
export function PlantStatusCard({ copy, to }: { copy: NonNullable<ReturnType<typeof statusCopy>>; to?: string }) {
  const ok = copy.tone === 'ok';
  const Icon = ok ? Check : Eye;
  const body = (
    <>
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full text-white',
          ok ? 'bg-ok' : 'bg-warn',
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="grid gap-0.5">
        <p className="text-[0.9375rem] font-bold">{copy.title}</p>
        <p className="text-[0.8125rem] leading-snug">{copy.detail}</p>
      </div>
      {to && (
        <>
          <span className="sr-only">Compare photos</span>
          <ChevronRight className="ml-auto size-5 shrink-0" aria-hidden="true" />
        </>
      )}
    </>
  );
  const className = cn(
    'flex items-center gap-3 rounded-[1.25rem] px-4 py-3.5',
    ok ? 'bg-ok-soft text-ok-ink' : 'bg-warn-soft text-warn-ink',
  );
  return (
    <section aria-label="Condition">
      {to ? (
        <Link to={to} className={cn(className, 'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2')}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
    </section>
  );
}
