import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export function PlantSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search your plants"
        aria-label="Search your plants"
        className="pl-10"
      />
    </div>
  );
}
