export default function SkeletonCards({ count = 12 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-2 flex items-center gap-2.5"
        >
          <div className="w-[52px] h-[52px] rounded-lg vdj-skeleton shrink-0" />
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className="h-[11px] w-4/5 rounded vdj-skeleton" />
            <div className="h-[9px] w-3/5 rounded vdj-skeleton" />
            <div className="h-[8px] w-1/3 rounded vdj-skeleton" />
          </div>
          <div className="flex flex-col gap-1 shrink-0">
            <div className="w-[23px] h-[19px] rounded vdj-skeleton" />
            <div className="w-[23px] h-[19px] rounded vdj-skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}
