"use client";

import { Search } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const searchSchema = z.object({
  query: z.string().trim().min(2, "Enter at least two characters."),
});

type SearchForm = z.infer<typeof searchSchema>;

export function HeroSearch() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SearchForm>({
    resolver: zodResolver(searchSchema),
  });

  return (
    <form
      onSubmit={handleSubmit(({ query }) => {
        const params = new URLSearchParams({ cuisine: query.trim() });
        router.push(`/restaurants?${params.toString()}`);
      })}
      className="mt-8 rounded-[1.75rem] border border-[#e3d7cb] bg-white p-3 shadow-[0_18px_55px_rgba(84,54,35,0.12)]"
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#938980]"
          />
          <Input
            {...register("query")}
            aria-label="Search by cuisine"
            placeholder="Search by cuisine"
            className="border-0 pl-11 shadow-none focus:ring-0"
          />
        </div>
        <Button type="submit" size="lg" className="shrink-0">
          Explore food
        </Button>
      </div>
      {errors.query ? (
        <p className="px-4 pb-2 pt-1 text-xs text-[#b4422b]">
          {errors.query.message}
        </p>
      ) : (
        <p className="px-4 pb-2 pt-1 text-xs text-[#8a8179]">
          Search uses the backend-supported cuisine filter.
        </p>
      )}
    </form>
  );
}
