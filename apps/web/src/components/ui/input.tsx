import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-12 w-full rounded-2xl border border-[#ded3c8] bg-white px-4 text-sm text-[#25211e] outline-none transition focus:border-[#e75b38] focus:ring-4 focus:ring-[#e75b38]/10",
        className,
      )}
      {...props}
    />
  );
});
