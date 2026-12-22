import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

// The one-tap disclosure behind "How it works": who processes the photo, and what happens to it
// when it is saved with a plant.
// The main line stays in the app's own voice; the provider is named here.
export function IdentifyHowItWorks() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="link" size="sm" className="tap-expand h-auto px-0 text-sm">
          How it works
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto w-full max-w-md rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle className="text-lg">How photos work</SheetTitle>
          <SheetDescription>What happens to the photo you pick.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-3 px-4 pb-4 text-sm">
          <p>
            Your photo is processed by Google Gemini, an AI model, which suggests what the plant might be.
            Rootine shows the suggestions and you choose; nothing is added until you confirm.
          </p>
          <p>
            The photo is shrunk on your device first, which also removes its location data. Identifying a
            photo does not save it.
          </p>
          <p>
            If you add the plant, Rootine saves the photo with it. Anyone who has the exact link to a saved
            photo can see it: there is no login on photo links. The link is long and random and is only
            shown to you, but don't share it if you want the photo to stay private. Delete the plant and
            its photo is deleted too. If you don't add the plant, nothing is saved. On the demo account,
            plants and photos are cleared every night.
          </p>
          <p>
            Rootine uses Google's free tier, where photos sent to Gemini may be used to improve Google's
            services. Please don't pick photos you'd like to keep private.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
