export default function PortalLoading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading portal">
      <div className="h-8 w-48 rounded bg-slate-200/70" />
      <div className="h-16 rounded-xl bg-slate-100" />
      <div className="grid grid-cols-2 gap-2">
        <div className="h-24 rounded-xl bg-slate-100" />
        <div className="h-24 rounded-xl bg-slate-100" />
        <div className="h-24 rounded-xl bg-slate-100" />
        <div className="h-24 rounded-xl bg-slate-100" />
      </div>
      <div className="h-44 rounded-2xl bg-slate-100" />
      <div className="h-64 rounded-2xl bg-slate-100" />
    </div>
  );
}
