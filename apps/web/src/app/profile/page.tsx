import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-server";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { ProfileForm } from "@/components/profile/profile-form";
import { FoodPreferences } from "@/components/profile/food-preferences";

export const metadata: Metadata = {
  title: "Profile",
};

export const instant = false;

export default async function ProfilePage() {
  const user = await getSession();
  if (!user) redirect("/login");

  return (
    <PageContainer className="py-16 sm:py-20">
      <PageHeading
        eyebrow="User profile"
        title="Your preferences, in one place."
        description="Manage the dietary, allergen, budget and delivery preferences used by Twiggy's backend guardrails."
      />
      <div className="mt-12 max-w-3xl rounded-[2rem] border border-[#e5dacd] bg-white p-7 shadow-[0_18px_55px_rgba(84,54,35,0.09)] sm:p-9">
        <ProfileForm user={user} />
      </div>
      <FoodPreferences />
    </PageContainer>
  );
}
