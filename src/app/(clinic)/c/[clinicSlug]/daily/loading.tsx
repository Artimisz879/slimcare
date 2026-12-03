export default function DailyReportsLoading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading daily reports">
      <div className="h-8 w-56 rounded bg-slate-200/70" />
      <div className="mt-2 h-4 w-full max-w-2xl rounded bg-slate-100" />
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card h-24" />
        <div className="card h-24" />
        <div className="card h-24" />
        <div className="card h-24" />
      </div>
      <div className="card mt-6 overflow-hidden">
        <div className="h-16 border-b border-slate-100 bg-slate-50/60" />
        <div className="space-y-2 p-5">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-10 rounded bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}
