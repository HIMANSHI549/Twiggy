export function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <header className="max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e75b38]">
        {eyebrow}
      </p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-[#25211e] sm:text-5xl">
        {title}
      </h1>
      <p className="mt-5 text-base leading-7 text-[#746b64]">
        {description}
      </p>
    </header>
  );
}
