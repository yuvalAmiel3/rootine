import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="grid gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <Link to="/" className="text-primary underline-offset-4 hover:underline">
        Back to your plants
      </Link>
    </div>
  );
}
