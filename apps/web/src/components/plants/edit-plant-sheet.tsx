import { plantDisplayName, type Plant, type Room } from '@rootine/shared';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { EditPlantForm } from './edit-plant-form';

// "Edit plant" as a sheet that slides up from the bottom, kept to the width of the page column.
// The form closes it when saved or cancelled. (The form is only mounted while open, so it
// starts from the plant's current values every time.)
export function EditPlantSheet({
  plant,
  rooms,
  open,
  onOpenChange,
}: {
  plant: Plant;
  rooms: Room[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[92svh] w-full max-w-md overflow-y-auto rounded-t-sheet pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle className="text-lg">Edit <bdi>{plantDisplayName(plant)}</bdi></SheetTitle>
          <SheetDescription>Change the nickname or move the plant to another room.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          <EditPlantForm plant={plant} rooms={rooms} onDone={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
