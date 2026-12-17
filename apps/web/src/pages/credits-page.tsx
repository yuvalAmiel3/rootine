import { BackButton } from '@/components/layout/back-button';
import { photoCredits } from '@/lib/photo-credits';

// Credit for the demo plant photos, as their licenses ask. Reached from the profile page.
export function CreditsPage() {
  return (
    <div className="mx-auto grid w-full max-w-md gap-6 p-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <BackButton />
      <main className="grid gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Photo credits</h1>
        <p className="text-muted-foreground">
          The photos of the demo plants come from Wikimedia Commons. Each was cropped to a square
          and resized.
        </p>
        <ul className="grid gap-4">
          {photoCredits.map((credit) => (
            <li key={credit.plant} className="grid gap-0.5 border-b border-border pb-4 last:border-0">
              <strong className="font-semibold">{credit.plant}</strong>
              <span className="text-sm text-muted-foreground">
                Photo by {credit.author} ·{' '}
                <a
                  href={credit.licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  {credit.license}
                </a>
              </span>
              <a
                href={credit.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary underline-offset-4 hover:underline"
              >
                View on Wikimedia Commons
              </a>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
