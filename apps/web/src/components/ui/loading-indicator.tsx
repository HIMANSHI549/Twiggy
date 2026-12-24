export function LoadingIndicator({
  label = "Loading",
}: {
  label?: string;
}) {
  return (
    <div className="flex items-center gap-3 text-sm text-[#746b64]">
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-[#e75b38]/25 border-t-[#e75b38]"
      />
      {label}
    </div>
  );
}
