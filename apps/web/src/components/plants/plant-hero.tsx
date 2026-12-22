import { plantDisplayName, type Plant } from '@rootine/shared';
import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { PlantPhoto } from './plant-photo';

// The photo at the top of the plant page, 60% of the screen's height so a plant is not cropped at
// the pot. With a photo, tapping it opens the whole picture full screen (see below); without
// one it is the leaf tile and there is nothing to open.
//
// The viewer is a modal dialog named "Photo of <name>". Whether it is open lives in the page's
// history entry (the page passes open and onOpenChange): the back gesture or button closes it,
// like Escape and the close button, and focus returns to the photo.
export function PlantHero({
  plant,
  open,
  onOpenChange,
}: {
  plant: Plant;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // bg-accent: the same soft green as the leaf tile on Home (it only shows when there is no photo).
  const hero = <PlantPhoto plant={plant} className="h-[60svh] max-h-[40rem] min-h-72 w-full bg-accent" />;
  if (!plant.photoUrl) return hero;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Trigger
        aria-label="View photo full screen"
        className="block w-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {hero}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none"
        >
          <DialogPrimitive.Title className="sr-only">
            Photo of {plantDisplayName(plant)}
          </DialogPrimitive.Title>
          {/* The whole photo, never cropped: object-contain on black. Decorative; the title names it. */}
          <img src={plant.photoUrl} alt="" className="size-full object-contain" />
          <DialogPrimitive.Close
            aria-label="Close photo"
            className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-4 flex size-tap items-center justify-center rounded-full bg-black/60 text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
