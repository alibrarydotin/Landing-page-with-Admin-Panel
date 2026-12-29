export function ScreenSuspenseFallback({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        compact
          ? 'w-full min-h-[55vh] rounded-2xl bg-[#FFF8F0] border border-[#E6DCD2]/70 flex flex-col items-center justify-center p-8 gap-3'
          : 'min-h-screen w-full bg-[#FFF8F0] flex flex-col items-center justify-center p-6 gap-3'
      }
    >
      <div
        className="w-9 h-9 rounded-full border-[3px] border-[#E6DCD2] border-t-[#411902] animate-spin"
        aria-hidden="true"
      />
      <p className="font-label text-xs tracking-wide text-[#574238]">
        Loading One More Scoop…
      </p>
    </div>
  );
}
