import { Dialog as DialogPrimitive } from 'radix-ui';
import { Viewfinder } from '@/components/brand/viewfinder';

// The full-screen view while the photo is being identified: the user's own photo, blurred and
// darkened behind, and sharp in the middle inside the viewfinder corners with the scan line.
// It is a modal dialog (a real one: focus stays inside, Esc and Cancel both cancel, the page
// behind does not scroll or get read out). Focus starts on Cancel, the only button.
// Under prefers-reduced-motion the scan line and the pulsing dots stand still.
export function IdentifyingScreen({
  open,
  preview,
  onCancel,
}: {
  open: boolean;
  preview: string;
  onCancel: () => void;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-night px-screen pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-night-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none"
        >
          {/* The photo again, as a blurred backdrop. Decorative: the sharp copy is the content. */}
          <img
            src={preview}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 size-full scale-125 object-cover blur-2xl"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-night/80" />

          <div className="relative flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8 text-center">
            <Viewfinder className="[--vf-color:#fff] [--vf-corner:2.75rem] [--vf-radius:1.125rem] [--vf-scan:var(--scan)] [--vf-size:15rem] [--vf-weight:4px]">
              <img
                src={preview}
                alt=""
                className="absolute inset-[0.875rem] size-[calc(100%-1.75rem)] rounded-2xl object-cover"
              />
            </Viewfinder>

            <div className="grid gap-2">
              <DialogPrimitive.Title className="text-[1.625rem] leading-tight font-extrabold tracking-tight">
                Looking closely at your plant
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="mx-auto max-w-72 text-base text-night-foreground/80">
                Leaves, shape and colour. This usually takes a few seconds.
              </DialogPrimitive.Description>
            </div>

            <div aria-hidden="true" className="flex gap-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="size-2 animate-pulse rounded-full bg-scan motion-reduce:animate-none"
                  style={{ animationDelay: `${i * 0.25}s` }}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="relative h-14 w-full max-w-md rounded-2xl border border-white/40 bg-white/10 text-base font-semibold text-night-foreground outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-night-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-night"
          >
            Cancel
          </button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
