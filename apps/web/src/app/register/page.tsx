import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";
import { PageContainer } from "@/components/layout/page-container";

export const metadata: Metadata = {
  title: "Register",
};

export default function RegisterPage() {
  return (
    <PageContainer className="grid min-h-[70vh] place-items-center py-16">
      <div className="w-full max-w-md rounded-[2rem] border border-[#e5dacd] bg-white p-7 shadow-[0_18px_55px_rgba(84,54,35,0.09)] sm:p-9">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e75b38]">
          New account
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Start with Twiggy
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#746b64]">
          Create your account. Your password is validated by the Commerce API
          and never stored by the frontend.
        </p>
        <RegisterForm />
        <p className="mt-6 text-center text-sm text-[#746b64]">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-[#e75b38]">
            Log in
          </Link>
        </p>
      </div>
    </PageContainer>
  );
}
