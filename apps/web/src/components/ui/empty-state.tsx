import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[2rem] border border-dashed border-[#d9cdbc] bg-[#fffaf5] px-6 py-14 text-center">
      <h2 className="text-xl font-semibold text-[#25211e]">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#746b64]">
        {description}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
