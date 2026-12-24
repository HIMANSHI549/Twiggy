export function ErrorState({
  title = "Something went wrong",
  description = "Please try again shortly.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-5">
      <h2 className="font-semibold text-[#a43b25]">{title}</h2>
      <p className="mt-1 text-sm text-[#7d4d42]">{description}</p>
    </div>
  );
}
