import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChatInterface } from "@/components/chat/chat-interface";
import { PageContainer } from "@/components/layout/page-container";
import { getSession } from "@/lib/auth-server";

export const metadata: Metadata = {
  title: "Ask Genie",
};

export const instant = false;

export default async function ChatPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  return (
    <PageContainer className="py-8 sm:py-10">
      <ChatInterface userName={user.name} />
    </PageContainer>
  );
}
