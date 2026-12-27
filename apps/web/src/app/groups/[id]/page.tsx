import { redirect, notFound } from "next/navigation";
import { getSession, getSessionToken } from "@/lib/auth-server";
import { ApiRequestError, createApiClient } from "@/lib/api-client";
import { fetchMenu } from "@/lib/restaurant-data";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { GroupDetail } from "@/components/groups/group-detail";
import type { GroupView } from "@/lib/group-types";

export const instant = false;

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) redirect("/login");
  const token = await getSessionToken();
  const { id } = await params;
  let group: GroupView;
  try {
    const response = await createApiClient().commerce.request<{ data: GroupView }>(
      "/api/groups/" + encodeURIComponent(id), { cache: "no-store" }, `Bearer ${token}`,
    );
    group = response.data;
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === "GROUP_NOT_FOUND") notFound();
    throw error;
  }
  const menu = group.restaurant ? await fetchMenu(group.restaurant.id) : null;
  return (
    <PageContainer className="py-16">
      <PageHeading eyebrow="Group ordering" title={group.restaurant?.name ?? "Group order"} description="Add your own dishes and review the shared cart." />
      <GroupDetail initialGroup={group} dishes={menu?.data ?? []} />
    </PageContainer>
  );
}
