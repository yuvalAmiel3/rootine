import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Border widths and radii of the four corners; the weight and the radius come from CSS variables
// (--vf-weight, --vf-radius) so a bigger viewfinder can have thicker, rounder corners.
const w = 'var(--vf-weight)';
const r = 'var(--vf-radius)';
const corners = [
  { top: 0, left: 0, borderWidth: `${w} 0 0 ${w}`, borderRadius: `${r} 0 0 0` },
  { top: 0, right: 0, borderWidth: `${w} ${w} 0 0`, borderRadius: `0 ${r} 0 0` },
  { bottom: 0, left: 0, borderWidth: `0 0 ${w} ${w}`, borderRadius: `0 0 0 ${r}` },
  { bottom: 0, right: 0, borderWidth: `0 ${w} ${w} 0`, borderRadius: `0 0 ${r} 0` },
];

// The splash's viewfinder: four corner brackets around `children`, with a scan line moving over
// them. Styles and keyframes are the .splash-* rules in index.css (the scan line stops under
// prefers-reduced-motion; the corners stay). Used by the splash and by the Identifying screen,
// which passes a className that sets the --vf-* variables (size, colors) for a bigger one.
export function Viewfinder({
  children,
  onCycleEnd,
  className,
}: {
  children?: ReactNode;
  onCycleEnd?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('splash-vf', className)} aria-hidden="true">
      {corners.map((style, i) => (
        <div key={i} className="splash-corner" style={style} />
      ))}
      {children}
      <div className="splash-scan" onAnimationIteration={onCycleEnd} />
    </div>
  );
}
