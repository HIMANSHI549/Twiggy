import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { CategoryGrid } from "@/components/home/category-grid";
import { GeniePromo } from "@/components/home/genie-promo";
import { HeroSearch } from "@/components/home/hero-search";
import { PageContainer } from "@/components/layout/page-container";
import { RestaurantGrid } from "@/components/restaurants/restaurant-grid";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { fetchRestaurants } from "@/lib/restaurant-data";
import type { Restaurant } from "@/lib/types";

export const instant = false;

export default async function Home() {
  let featuredRestaurants: Restaurant[] = [];
  let featuredError = false;
  try {
    const response = await fetchRestaurants({ page: 1, limit: 3 });
    featuredRestaurants = response.data;
  } catch {
    featuredError = true;
  }

  return (
    <>
      <section className="relative overflow-hidden border-b border-[#eadfd6] bg-[#fbf7f1]">
        <PageContainer className="grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#e2d5c8] bg-white px-3 py-1.5 text-xs font-semibold text-[#6c625b]">
              <Sparkles size={14} className="text-[#e75b38]" />
              Food discovery with Genie
            </div>
            <h1 className="mt-6 max-w-3xl text-5xl font-semibold leading-[1.02] tracking-tight text-[#25211e] sm:text-6xl lg:text-7xl">
              Good food,
              <span className="text-[#e75b38]"> simply found.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[#746b64] sm:text-lg">
              Browse your favourites or tell Genie what you are craving. Twiggy
              is designed around clear choices, thoughtful preferences and a
              calmer way to order.
            </p>
            <HeroSearch />
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-[#746b64]">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-[#5b8b64]" />
                Preference-aware
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-[#5b8b64]" />
                Conversational discovery
              </span>
            </div>
          </div>
          <div className="relative min-h-[440px] overflow-hidden rounded-[2.25rem] bg-[#eadfd6] shadow-[0_25px_70px_rgba(80,52,35,0.16)]">
            <Image
              src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=1200&q=90"
              alt="A colourful food table"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 45vw"
              className="object-cover"
            />
            <div className="absolute inset-x-5 bottom-5 rounded-[1.35rem] bg-white/90 p-4 backdrop-blur">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#e75b38]">
                Twiggy experience
              </p>
              <p className="mt-1 text-sm font-semibold text-[#25211e]">
                Browse normally or ask Genie naturally.
              </p>
            </div>
          </div>
        </PageContainer>
      </section>

      <section className="py-16 sm:py-20">
        <PageContainer>
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e75b38]">
                Live collection
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#25211e]">
                Featured restaurants
              </h2>
              <p className="mt-2 text-sm text-[#746b64]">
                Live restaurant data from the Commerce API.
              </p>
            </div>
            <Link
              href="/restaurants"
              className="hidden items-center gap-2 text-sm font-semibold text-[#e75b38] sm:flex"
            >
              View discovery
              <ArrowRight size={16} />
            </Link>
          </div>
          {featuredError ? (
            <div className="mt-8">
              <ErrorState
                title="Featured restaurants unavailable"
                description="The Commerce API could not return live restaurants."
              />
            </div>
          ) : featuredRestaurants.length === 0 ? (
            <p className="mt-8 text-sm text-[#746b64]">
              No featured restaurants are currently available.
            </p>
          ) : (
            <div className="mt-8">
              <RestaurantGrid restaurants={featuredRestaurants} />
            </div>
          )}
        </PageContainer>
      </section>

      <section className="bg-[#f4ede6] py-16 sm:py-20">
        <PageContainer>
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e75b38]">
              Browse by mood
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#25211e]">
              Whatever you are craving
            </h2>
          </div>
          <div className="mt-8">
            <CategoryGrid />
          </div>
        </PageContainer>
      </section>

      <section className="py-16 sm:py-20">
        <PageContainer>
          <GeniePromo />
        </PageContainer>
      </section>

      <section className="pb-16 sm:pb-20">
        <PageContainer>
          <div className="rounded-[2rem] border border-[#e5dacd] bg-white px-6 py-10 text-center sm:px-10">
            <h2 className="text-3xl font-semibold tracking-tight text-[#25211e]">
              Ready to make dinner easier?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#746b64]">
              Create an account when authentication integration is added in a
              later frontend step.
            </p>
            <div className="mt-7 flex justify-center gap-3">
              <Link href="/register">
                <Button size="lg">Create account</Button>
              </Link>
              <Link href="/restaurants">
                <Button variant="secondary" size="lg">Browse preview</Button>
              </Link>
            </div>
          </div>
        </PageContainer>
      </section>
    </>
  );
}
