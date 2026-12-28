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
// later", then "Recovered" pops in. The viewfinder corners fade out when the scan ends, before the
// first pill pops in. The timings are in index.css (.welcome-*) and set here as delays.
//
// The area takes whatever height the screen has left (flex-1) between 152 px and 380 px, and the
// cards are sized from it with container units (cqw, cqh), so they shrink to fit instead of the
// page scrolling. The widths are fixed shares of the area's width (62% and 56%, one at each side),
// so the cards overlap by 18% of it at every size: the overlap is what tells "the same plant,
// later". A short area makes the cards wider than tall, and object-cover crops the photos (the
// plant is centered in both, so what goes is wall and floor). Both pills sit the same distance from
// the bottom edge of their card, whatever its size.
export function WelcomeCards() {
  return (
    <div className="relative min-h-[9.5rem] max-h-[23.75rem] flex-1 [container-type:size]">
      <div
        className="welcome-rise absolute top-0 left-0 h-[78.95cqh] w-[62cqw] overflow-hidden rounded-[1.625rem]"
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
        <span className="welcome-pop absolute bottom-[1.125rem] left-3.5" style={delay(2300)}>
          <span className={`${pill} bg-warn-soft text-warn-ink`}>
            <Eye className="size-[0.9375rem]" strokeWidth={2.4} aria-hidden="true" />
            Yellow leaves
          </span>
        </span>
      </div>

      <div
        className="welcome-rise absolute top-[18.42cqh] right-0 h-[78.95cqh] w-[56cqw]"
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
