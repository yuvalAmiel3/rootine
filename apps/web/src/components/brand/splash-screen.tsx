// The full-screen loading state while the session check runs: a viewfinder with a scan line
// sweeping over a sprout whose new leaf grows. Styles and keyframes are in index.css (.splash-*).
export function SplashScreen() {
  return (
    <div role="status" className="splash">
      <span className="sr-only">Loading Rootine</span>
      <div className="splash-vf" aria-hidden="true">
        <div
          className="splash-corner"
          style={{ top: 0, left: 0, borderWidth: '3px 0 0 3px', borderRadius: '8px 0 0 0' }}
        />
        <div
          className="splash-corner"
          style={{ top: 0, right: 0, borderWidth: '3px 3px 0 0', borderRadius: '0 8px 0 0' }}
        />
        <div
          className="splash-corner"
          style={{ bottom: 0, left: 0, borderWidth: '0 0 3px 3px', borderRadius: '0 0 0 8px' }}
        />
        <div
          className="splash-corner"
          style={{ bottom: 0, right: 0, borderWidth: '0 3px 3px 0', borderRadius: '0 0 8px 0' }}
        />
        <svg
          width="76"
          height="76"
          viewBox="0 0 48 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 42H34" />
          <path d="M24 42C24 36 23.6 31 23.8 27" />
          <path className="splash-stem" d="M23.8 27C24 24 24 21 24 18" />
          <path
            d="M24 32C19 33 12 30 10 24C16 22 22 25 24 32Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M24 32Q17 28 10 24" strokeWidth="1.4" />
          <path
            d="M24 27C29 28 36 25 38 19C32 17 26 20 24 27Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M24 27Q31 23 38 19" strokeWidth="1.4" />
          <g className="splash-new-leaf">
            <path
              d="M24 18C19.5 14.5 19.5 8.5 25 4C29.5 9 29 14.5 24 18Z"
              fill="currentColor"
              fillOpacity="0.14"
            />
            <path d="M24 18Q24.8 11 25 4" strokeWidth="1.4" />
          </g>
        </svg>
        <div className="splash-scan" />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} aria-hidden="true">
        <div className="splash-dot" />
        <div style={{ fontSize: 21, fontWeight: 500, letterSpacing: '-0.3px', color: 'var(--primary-foreground)' }}>
          Rootine
        </div>
      </div>
    </div>
  );
}
