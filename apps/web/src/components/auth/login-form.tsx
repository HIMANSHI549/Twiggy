"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginFormValues } from "@/lib/auth-schemas";

export function LoginForm() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [apiError, setApiError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  async function submit(values: LoginFormValues) {
    setApiError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const payload = await response.json() as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setApiError(payload.error?.message ?? "Log in failed.");
        return;
      }
      await refresh();
      router.push("/profile");
      router.refresh();
    } catch {
      setApiError("Could not connect to the authentication service.");
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="mt-7 space-y-4" noValidate>
      {apiError ? <ErrorState title="Unable to log in" description={apiError} /> : null}
      <div>
        <label htmlFor="login-email" className="mb-2 block text-sm font-semibold">
          Email
        </label>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={Boolean(errors.email)}
          {...register("email")}
        />
        {errors.email ? (
          <p className="mt-1 text-xs text-[#b4422b]">{errors.email.message}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="login-password" className="mb-2 block text-sm font-semibold">
          Password
        </label>
        <Input
          id="login-password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          aria-invalid={Boolean(errors.password)}
          {...register("password")}
        />
        {errors.password ? (
          <p className="mt-1 text-xs text-[#b4422b]">{errors.password.message}</p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Log in"}
      </Button>
    </form>
  );
}
