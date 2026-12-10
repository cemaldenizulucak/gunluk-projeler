export function ProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading profile" className="grid animate-pulse gap-6 lg:grid-cols-[300px_1fr]">
      <div className="card space-y-3">
        <div className="mx-auto size-40 rounded-full bg-slate-200 dark:bg-slate-800" />
        <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-16 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}

export function BlockSkeleton({ label, h = 'h-64' }: { label: string; h?: string }) {
  return <div aria-busy="true" aria-label={label} className={`${h} animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800`} />;
}
