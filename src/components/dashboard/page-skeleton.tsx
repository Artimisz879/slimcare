export function PageSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-4 w-24 rounded bg-slate-200/70" />
      <div className="mt-3 h-8 w-64 rounded bg-slate-200/70" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card h-28" />
        <div className="card h-28" />
        <div className="card h-28" />
        <div className="card h-28" />
      </div>
      <div className="card mt-6 h-64" />
    </div>
  );
}
