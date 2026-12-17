export function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="grid gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">Coming soon.</p>
    </div>
  );
}
