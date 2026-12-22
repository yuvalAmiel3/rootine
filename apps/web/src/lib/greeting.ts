// "Good evening, Yuval": the greeting on Home, in two parts so the name (user-entered text) can be
// rendered on its own, in <bdi>. The first word of the display name is used; with no name there
// is just "Good evening".
export function greeting(
  now: Date,
  displayName: string | null | undefined,
): { salutation: string; name: string | null } {
  const hour = now.getHours();
  const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
  const firstName = displayName?.trim().split(/\s+/)[0];
  return { salutation: `Good ${part}`, name: firstName || null };
}

// "Monday, Dec 21"
export function dateLabel(now: Date): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(
    now,
  );
}
