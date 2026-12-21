import type { ReactNode } from 'react';

const corners = [
  { top: 0, left: 0, borderWidth: '3px 0 0 3px', borderRadius: '8px 0 0 0' },
  { top: 0, right: 0, borderWidth: '3px 3px 0 0', borderRadius: '0 8px 0 0' },
  { bottom: 0, left: 0, borderWidth: '0 0 3px 3px', borderRadius: '0 0 0 8px' },
  { bottom: 0, right: 0, borderWidth: '0 3px 3px 0', borderRadius: '0 0 8px 0' },
];

// The splash's viewfinder: four corner brackets around `children`, with a scan line moving over
// them. Styles and keyframes are the .splash-* rules in index.css (the scan line stops under
// prefers-reduced-motion; the corners stay). Used by the splash and by the photo identifier.
export function Viewfinder({
  children,
  onCycleEnd,
}: {
  children?: ReactNode;
  onCycleEnd?: () => void;
}) {
  return (
    <div className="splash-vf" aria-hidden="true">
      {corners.map((style, i) => (
        <div key={i} className="splash-corner" style={style} />
      ))}
      {children}
      <div className="splash-scan" onAnimationIteration={onCycleEnd} />
    </div>
  );
}
