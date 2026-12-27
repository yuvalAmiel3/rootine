import type { PlantCondition } from '@rootine/shared';
import { bySymptomPriority, symptomCauses, symptomLabels } from '@rootine/shared';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useId } from 'react';

// What the photo shows about the plant's health, on the result sheet.
//  - healthy: a green pill.
//  - symptom: a warm card. The most urgent symptom is the heading and its common causes follow, each a
//    title and a question the user can check by looking; any other symptoms are listed by name.
//    The causes are the hand-written ones in @rootine/shared, never text from the model.
//  - unclear: one quiet line in the muted text color (no green, no warm card): the photo did not show
//    the leaves well enough. The model's own note is not shown.
export function IdentifyCondition({ condition }: { condition: PlantCondition }) {
  const headingId = useId();
  if (condition.status === 'unclear') {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <EyeOff className="size-4 shrink-0" aria-hidden="true" />
        Couldn't see the leaves clearly. Try again in daylight.
      </p>
    );
  }
  if (condition.status === 'healthy') {
    return (
      <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ok-soft px-3 py-1 text-xs font-semibold text-ok-ink">
        <Check className="size-3.5" aria-hidden="true" />
        No problems spotted
      </p>
    );
  }
  // The most urgent symptom leads, whatever order the model listed them in (fixed, in @rootine/shared).
  const [first, ...others] = bySymptomPriority(condition.symptoms);
  if (condition.status !== 'symptom' || first === undefined) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-3 rounded-2xl bg-warn-soft p-4 text-warn-ink"
    >
      <div className="flex items-center gap-2">
        <Eye className="size-5 shrink-0" aria-hidden="true" />
        <h2 id={headingId} className="text-lg leading-tight font-bold">
          {symptomLabels[first].heading}
        </h2>
      </div>
      <p className="font-mono text-[0.6875rem] font-medium tracking-widest uppercase">
        Common causes
      </p>
      <ul className="grid gap-2 text-sm">
        {symptomCauses[first].map((cause) => (
          <li key={cause.title}>
            <strong className="font-semibold">{cause.title}:</strong> {cause.question}
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <p className="text-sm">
          Also spotted: {others.map((symptom) => symptomLabels[symptom].name).join(', ')}.
        </p>
      )}
      <p className="text-sm">
        Check again in about a week. A new photo shows if it's getting better.
      </p>
    </section>
  );
}
