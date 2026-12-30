import { ArrowLeft, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { cn } from '@/lib/utils';

// A round back arrow. It goes back in the browser history, so Home keeps its filters; if this
// page was opened directly (typed address, refresh) there is no history here, so it goes to
// `fallback` (Home unless the screen says otherwise).
// With variant="close" it is an X named "Close", for a screen that opens over the one before it; it goes
// back the same way.
export function BackButton({
  className,
  fallback = '/',
  variant = 'back',
}: {
  className?: string;
  fallback?: string;
  variant?: 'back' | 'close';
}) {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <button
      type="button"
      aria-label={variant === 'close' ? 'Close' : 'Go back'}
      onClick={() => void (location.key === 'default' ? navigate(fallback) : navigate(-1))}
      className={cn(
        'flex size-tap items-center justify-center rounded-full bg-background/80 shadow-sm backdrop-blur-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
    >
      {variant === 'close' ? <X className="size-5" aria-hidden="true" /> : <ArrowLeft className="size-5" aria-hidden="true" />}
    </button>
  );
}
