import { redirect } from "next/navigation";
import { getSession, getSessionToken } from "@/lib/auth-server";
import { createApiClient } from "@/lib/api-client";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { GroupList } from "@/components/groups/group-list";
import type { GroupSummary } from "@/lib/group-types";

export const metadata = { title: "Group ordering" };
export const instant = false;

export default async function GroupsPage({ searchParams }: {
  searchParams: Promise<{ restaurant?: string }>;
}) {
  if (!(await getSession())) redirect("/login");
  const token = await getSessionToken();
  const { restaurant } = await searchParams;
  let groups: GroupSummary[] = [];
  let error: string | null = null;
  try {
    const result = await createApiClient().commerce.request<{ data: GroupSummary[] }>(
      "/api/groups", { cache: "no-store" }, `Bearer ${token}`,
    );
    groups = result.data;
  } catch { error = "Groups could not be loaded."; }
  return (
    <PageContainer className="py-16">
      <PageHeading eyebrow="Group ordering" title="Order together" description="Create a restaurant group or join with an invite code." />
      <GroupList groups={groups} initialRestaurant={restaurant ?? ""} initialError={error} />
    </PageContainer>
  );
}
