import { Button } from '@/components/ui/button';

// The photo that was used to identify the plant, and that is saved with it when the form is sent.
// Saving is the default; the user can take it back here.
export function SavedPhoto({ url, onRemove }: { url: string; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-background p-3">
      <img src={url} alt="Photo to save with your plant" className="size-16 shrink-0 rounded-xl object-cover" />
      <div className="grid justify-items-start gap-1">
        <p className="text-sm">This photo will be saved with your plant.</p>
        <Button type="button" variant="link" size="sm" className="tap-expand h-auto px-0" onClick={onRemove}>
          Don't save the photo
        </Button>
      </div>
    </div>
  );
}
