import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { PageContainer } from "@/components/layout/page-container";

export const metadata: Metadata = {
  title: "Log in",
};

export default function LoginPage() {
  return (
    <PageContainer className="grid min-h-[70vh] place-items-center py-16">
      <div className="w-full max-w-md rounded-[2rem] border border-[#e5dacd] bg-white p-7 shadow-[0_18px_55px_rgba(84,54,35,0.09)] sm:p-9">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e75b38]">
          Account
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-3 text-sm leading-6 text-[#746b64]">
          Sign in with your Twiggy account. Your session is stored in a secure,
          HTTP-only cookie.
        </p>
        <LoginForm />
        <p className="mt-6 text-center text-sm text-[#746b64]">
          New to Twiggy?{" "}
          <Link href="/register" className="font-semibold text-[#e75b38]">
            Create an account
          </Link>
        </p>
      </div>
    </PageContainer>
  );
}
