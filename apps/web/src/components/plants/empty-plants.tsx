import { ScanLine } from 'lucide-react';

const STEPS = [
  { title: 'Snap your plant', text: 'Or pick a photo you already have' },
  { title: 'We identify it', text: 'And check how it looks today' },
  { title: 'We remember it', text: 'Next photo, we show you what changed' },
];

// No plants yet: a dashed hatched box, then what happens next. The button that starts it is the
// floating "Scan a plant" on Home.
export function EmptyPlants() {
  return (
    <div className="grid gap-6">
      <div className="flex h-[250px] flex-col items-center justify-center gap-3.5 rounded-sheet border-[1.5px] border-dashed border-muted-foreground/40 bg-[repeating-linear-gradient(135deg,var(--background)_0_14px,var(--secondary)_14px_15px)]">
        <span className="flex size-18 items-center justify-center rounded-full bg-primary text-primary-foreground motion-safe:animate-pulse">
          <ScanLine className="size-8" aria-hidden="true" />
        </span>
        <h2 className="font-heading text-[1.375rem] font-bold tracking-tight">Add your first plant</h2>
      </div>
      <ol className="grid gap-4 px-1">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card font-heading text-sm font-bold"
            >
              {i + 1}
            </span>
            <span className="grid gap-0.5">
              <span className="text-[0.9375rem] font-bold">{step.title}</span>
              <span className="text-[0.8125rem] text-muted-foreground">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
