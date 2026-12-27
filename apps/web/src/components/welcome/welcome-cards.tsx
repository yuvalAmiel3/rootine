import { Check, Eye } from 'lucide-react';
import type { CSSProperties } from 'react';
import after from '@/assets/welcome/after.webp';
import before from '@/assets/welcome/before.webp';
import { Viewfinder } from '@/components/brand/viewfinder';

const delay = (ms: number): CSSProperties => ({ '--welcome-delay': `${ms}ms` }) as CSSProperties;

const pill = 'inline-flex h-7 items-center gap-1.5 rounded-2xl pr-3 pl-2 text-xs font-bold';

// The two photo cards of the Welcome screen: the same plant, sick and then recovered. The photos
// are decorative (empty alt); the pills and the label say what they show, as real text.
// First card: rises, the green band scans it once, then "Yellow leaves" pops in. Second card (lower
// and to the right, with a border in the page color so it overlaps cleanly): rises with "3 weeks
// later", then "Recovered" pops in. The timings are in index.css (.welcome-*) and set here as delays.
export function WelcomeCards() {
  return (
    <div className="relative h-[clamp(16.25rem,45dvh,23.75rem)] shrink-0">
      <div
        className="welcome-rise absolute top-0 left-0 h-[78.95%] w-[62%] overflow-hidden rounded-[1.625rem]"
        style={delay(0)}
      >
        <img
          src={before}
          alt=""
          width={480}
          height={600}
          decoding="async"
          fetchPriority="high"
          className="size-full object-cover"
        />
        <div className="absolute inset-3.5">
          <Viewfinder className="welcome-vf vf-band [--vf-color:var(--on-photo)] [--vf-corner:1.625rem] [--vf-h:100%] [--vf-radius:0.75rem] [--vf-scan:var(--scan)] [--vf-w:100%] [--vf-weight:3px]" />
        </div>
      </div>
      <span className="welcome-pop absolute bottom-[calc(21.05%-0.0625rem)] left-3.5" style={delay(2100)}>
        <span className={`${pill} bg-warn-soft text-warn-ink`}>
          <Eye className="size-[0.9375rem]" strokeWidth={2.4} aria-hidden="true" />
          Yellow leaves
        </span>
      </span>

      <div
        className="welcome-rise absolute top-[18.42%] right-0 h-[78.95%] w-[56%]"
        style={delay(2900)}
      >
        <img
          src={after}
          alt=""
          width={480}
          height={600}
          decoding="async"
          className="size-full rounded-[1.625rem] border-[5px] border-background object-cover"
        />
        <span className="absolute top-3.5 left-3.5 rounded-lg bg-card/90 px-2 py-1 font-mono text-[0.6875rem] font-semibold tracking-[0.08em] text-foreground">
          3 WEEKS LATER
        </span>
        <span className="welcome-pop absolute right-3.5 bottom-[1.125rem]" style={delay(3500)}>
          <span className={`${pill} bg-ok-soft text-ok-ink`}>
            <Check className="size-[0.9375rem]" strokeWidth={2.4} aria-hidden="true" />
            Recovered
          </span>
        </span>
      </div>
    </div>
  );
}
