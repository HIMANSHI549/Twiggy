import Link from "next/link";
import { Button } from "@/components/ui/button";

export function RestaurantPagination({
  page,
  totalPages,
  query,
}: {
  page: number;
  totalPages: number;
  query: URLSearchParams;
}) {
  function href(nextPage: number) {
    const params = new URLSearchParams(query);
    params.set("page", String(nextPage));
    return `/restaurants?${params.toString()}`;
  }

  return (
    <div className="mt-8 flex items-center justify-between">
      {page > 1 ? (
        <Link href={href(page - 1)}>
          <Button variant="secondary">Previous</Button>
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-[#746b64]">
        Page {page} of {Math.max(totalPages, 1)}
      </span>
      {page < totalPages ? (
        <Link href={href(page + 1)}>
          <Button variant="secondary">Next</Button>
        </Link>
      ) : (
        <span />
      )}
    </div>
  );
}
