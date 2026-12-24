import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Clock3, Star } from "lucide-react";
import type { Restaurant } from "@/lib/types";

export function RestaurantCard({
  restaurant,
}: {
  restaurant: Restaurant;
}) {
  return (
    <article className="group overflow-hidden rounded-[1.75rem] border border-[#e5dacd] bg-white shadow-[0_10px_40px_rgba(71,51,37,0.07)]">
      <div className="relative aspect-[16/10] overflow-hidden bg-[#eadfd6]">
        <Image
          src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=85"
          alt="A selection of prepared food"
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6f645d] backdrop-blur">
          Food preview
        </span>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-[#25211e]">
              {restaurant.name}
            </h3>
            <p className="mt-1 text-sm text-[#746b64]">
              {restaurant.cuisine} · {restaurant.city}
            </p>
          </div>
          <Link
            href={`/restaurants/${restaurant.id}`}
            aria-label={`View ${restaurant.name}`}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f6ede5] text-[#e75b38] transition-colors group-hover:bg-[#e75b38] group-hover:text-white"
          >
            <ArrowUpRight size={18} />
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#746b64]">
          <span className="flex items-center gap-1.5">
            <Star size={14} className="fill-[#efb94b] text-[#efb94b]" />
            {restaurant.rating.toFixed(1)}
          </span>
          <span>Price band {restaurant.priceBand}</span>
          <span className={restaurant.isOpen ? "text-[#477b52]" : "text-[#b4422b]"}>
            {restaurant.isOpen ? "Open" : "Closed"}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-[#746b64]">
          <Clock3 size={14} />
          {restaurant.deliveryEta
            ? `${restaurant.deliveryEta.totalMinutes} min estimated`
            : "Delivery estimate unavailable"}
        </div>
      </div>
    </article>
  );
}
