import type { ReactNode } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { Button } from '@/components/ui/button';

export type ProblemAction = { label: string; icon?: ReactNode; onClick: () => void };

// A full-screen "this did not work" view for the identify flow: "We couldn't find a plant here",
// "Our AI is taking a short break", "Something went wrong". One layout, two heads:
//  - with photoUrl: the user's photo as a grayed card on top (the answer is about the photo);
//  - without: a round neutral icon on top (the problem is not about the photo).
// Then the heading, a line of plain words, and the actions at the bottom: a dark main button, an
// optional light one, and an optional quiet "type it" link. It is a modal dialog; Esc and the link
// both go back to the form (onDismiss), where the species can be typed.
// Neutral colors only: this is not a success, and the screen is not the user's fault.
export function IdentifyProblem({
  photoUrl,
  icon,
  heading,
  body,
  primary,
  secondary,
  typeItLabel,
  onDismiss,
}: {
  photoUrl?: string;
  icon?: ReactNode;
  heading: string;
  body: string;
  primary: ProblemAction;
  secondary?: ProblemAction;
  /** A quiet link that goes back to the form, for screens whose buttons both do something else. */
  typeItLabel?: string;
  onDismiss: () => void;
}) {
  return (
    <DialogPrimitive.Root open onOpenChange={(next) => !next && onDismiss()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col overflow-y-auto bg-background px-screen pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Your photo"
              className="h-[40vh] max-h-96 min-h-48 w-full shrink-0 rounded-sheet object-cover brightness-105 contrast-80 grayscale"
            />
          ) : (
            <span
              aria-hidden="true"
              className="mx-auto mt-16 flex size-24 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground motion-safe:animate-pulse"
            >
              {icon}
            </span>
          )}

          <div
            className={`grid gap-2.5 animate-in fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none ${photoUrl ? 'mt-7 text-left' : 'mt-6 justify-items-center text-center'}`}
          >
            <DialogPrimitive.Title className="text-[1.875rem] leading-none font-extrabold tracking-tight [overflow-wrap:anywhere]">
              {heading}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-[0.9375rem] leading-relaxed text-muted-foreground">
              {body}
            </DialogPrimitive.Description>
          </div>

          <div className="mt-auto grid gap-2.5 pt-8 [&>button]:w-full">
            <Button type="button" size="lg" onClick={primary.onClick}>
              {primary.icon}
              {primary.label}
            </Button>
            {secondary && (
              <Button type="button" size="lg" variant="outline" onClick={secondary.onClick}>
                {secondary.icon}
                {secondary.label}
              </Button>
            )}
            {typeItLabel && (
              <button
                type="button"
                onClick={onDismiss}
                className="tap-expand mx-auto w-fit text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {typeItLabel}
              </button>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
