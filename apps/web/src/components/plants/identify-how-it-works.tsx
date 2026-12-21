import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

// The one-tap disclosure behind "How it works": who processes the photo and what happens to it.
// The main line stays in the app's own voice; the provider is named here.
export function IdentifyHowItWorks() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="link" size="sm" className="h-auto px-0 text-sm">
          How it works
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto w-full max-w-md rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle className="text-lg">How plant identification works</SheetTitle>
          <SheetDescription>What happens to the photo you pick.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-3 px-4 pb-4 text-sm">
          <p>
            Your photo is processed by Google Gemini, an AI model, which suggests what the plant might be.
            Rootine shows the suggestions and you choose; nothing is added until you confirm.
          </p>
          <p>
            The photo is shrunk on your device first, which also removes its location data. Rootine does not
            keep it.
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
