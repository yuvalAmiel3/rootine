import { Check, Eye } from 'lucide-react';
import { statusCopy } from '@/lib/history-copy';
import { cn } from '@/lib/utils';

// The card under the plant's photo: "Recovered in 3 weeks", "Steady" or "Needs a look". The text and
// the choice come from the shared rules and lib/history-copy; nothing here comes from the model.
export function PlantStatusCard({ copy }: { copy: NonNullable<ReturnType<typeof statusCopy>> }) {
  const ok = copy.tone === 'ok';
  const Icon = ok ? Check : Eye;
  return (
    <section
      aria-label="Condition"
      className={cn(
        'flex items-center gap-3 rounded-[1.25rem] px-4 py-3.5',
        ok ? 'bg-ok-soft text-ok-ink' : 'bg-warn-soft text-warn-ink',
      )}
    >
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
    </section>
  );
}
