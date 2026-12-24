import Link from "next/link";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Twiggy home">
      <span className="grid h-9 w-9 place-items-center rounded-[0.9rem] bg-[#e75b38] text-lg font-black text-white shadow-sm">
        T
      </span>
      {!compact ? (
        <span className="text-xl font-bold tracking-tight text-[#25211e]">
          Twiggy
        </span>
      ) : null}
    </Link>
  );
}
