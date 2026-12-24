"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import {
  registerSchema,
  type RegisterFormValues,
} from "@/lib/auth-schemas";

export function RegisterForm() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [apiError, setApiError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  async function submit(values: RegisterFormValues) {
    setApiError(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          password: values.password,
        }),
      });
      const payload = await response.json() as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setApiError(payload.error?.message ?? "Registration failed.");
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
      {apiError ? <ErrorState title="Unable to register" description={apiError} /> : null}
      {[
        {
          id: "register-name",
          name: "name" as const,
          label: "Name",
          type: "text",
          autoComplete: "name",
          placeholder: "Your name",
        },
        {
          id: "register-email",
          name: "email" as const,
          label: "Email",
          type: "email",
          autoComplete: "email",
          placeholder: "you@example.com",
        },
        {
          id: "register-password",
          name: "password" as const,
          label: "Password",
          type: "password",
          autoComplete: "new-password",
          placeholder: "At least 8 characters",
        },
        {
          id: "register-confirm-password",
          name: "confirmPassword" as const,
          label: "Confirm password",
          type: "password",
          autoComplete: "new-password",
          placeholder: "Repeat your password",
        },
      ].map((field) => (
        <div key={field.id}>
          <label htmlFor={field.id} className="mb-2 block text-sm font-semibold">
            {field.label}
          </label>
          <Input
            id={field.id}
            type={field.type}
            autoComplete={field.autoComplete}
            placeholder={field.placeholder}
            aria-invalid={Boolean(errors[field.name])}
            {...register(field.name)}
          />
          {errors[field.name] ? (
            <p className="mt-1 text-xs text-[#b4422b]">
              {errors[field.name]?.message}
            </p>
          ) : null}
        </div>
      ))}
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
