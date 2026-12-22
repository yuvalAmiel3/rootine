import { plantDisplayName, type Plant } from '@rootine/shared';
import { useNavigate } from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDeletePlant } from '@/lib/plants';

// "Delete Monty?" with Cancel and Delete. Deleting cannot be undone, so it is always confirmed.
export function DeletePlantDialog({
  plant,
  open,
  onOpenChange,
}: {
  plant: Pick<Plant, 'id' | 'nickname' | 'speciesLabel'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useDeletePlant();
  const navigate = useNavigate();

  const changeOpen = (next: boolean) => {
    if (remove.isPending) return; // not while the request is running
    if (!next) remove.reset(); // an old error should not greet the next attempt
    onOpenChange(next);
  };

  // replace: Back must not return to a page for a plant that no longer exists.
  const confirm = () =>
    remove.mutate(plant.id, { onSuccess: () => void navigate('/', { replace: true }) });

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete <bdi>{plantDisplayName(plant)}</bdi>?</DialogTitle>
          <DialogDescription>This removes the plant for good. It cannot be undone.</DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <Alert variant="destructive">
            <AlertDescription>Could not delete this plant. Please try again.</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" disabled={remove.isPending} onClick={confirm}>
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
