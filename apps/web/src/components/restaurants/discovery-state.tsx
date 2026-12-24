import Link from "next/link";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export function DiscoveryError({
  retryHref,
}: {
  retryHref: string;
}) {
  return (
    <div className="space-y-4">
      <ErrorState
        title="Restaurant discovery is unavailable"
        description="The Commerce API could not return restaurants. Please try again."
      />
      <Link href={retryHref}>
        <Button variant="secondary">Retry</Button>
      </Link>
    </div>
  );
}

export function DiscoveryEmpty() {
  return (
    <EmptyState
      title="No restaurants match"
      description="Try clearing filters or widening your cuisine, city, price or rating search."
    />
  );
}
