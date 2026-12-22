// "Good evening, Yuval": the greeting on Home. The first word of the display name is used; with
// no name it is just "Good evening".
export function greeting(now: Date, displayName: string | null | undefined): string {
  const hour = now.getHours();
  const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
  const firstName = displayName?.trim().split(/\s+/)[0];
  return firstName ? `Good ${part}, ${firstName}` : `Good ${part}`;
}

// "Monday, Dec 21"
export function dateLabel(now: Date): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(
    now,
  );
}
