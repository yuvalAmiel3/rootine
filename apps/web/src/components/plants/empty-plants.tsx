import { Plus, Sprout } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export function EmptyPlants() {
  return (
    <div className="grid justify-items-center gap-3 py-16 text-center">
      <span className="flex size-20 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Sprout className="size-9" strokeWidth={1.5} aria-hidden="true" />
      </span>
      <h2 className="text-xl font-semibold tracking-tight">Add your first plant</h2>
      <p className="max-w-64 text-muted-foreground">
        Give it a name and a room, and it will show up here.
      </p>
      <Button asChild className="mt-2">
        <Link to="/plants/new">
          <Plus aria-hidden="true" />
          Add a plant
        </Link>
      </Button>
    </div>
  );
}
