import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="card mx-auto mt-16 max-w-md text-center">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">That address does not lead anywhere in this app.</p>
      <Link to="/" className="btn btn-primary mt-4">Go to search</Link>
    </div>
  );
}
