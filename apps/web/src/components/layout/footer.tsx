import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function Footer() {
  return (
    <footer className="border-t border-[#eadfd6] bg-[#f4ede6]">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1fr_auto_auto]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-6 text-[#746b64]">
            A thoughtful food-ordering experience with a conversational assistant
            built for the next step.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-[#25211e]">Explore</h2>
          <div className="mt-3 flex flex-col gap-2 text-sm text-[#746b64]">
            <Link href="/restaurants" className="hover:text-[#e75b38]">Restaurants</Link>
            <Link href="/chat" className="hover:text-[#e75b38]">Ask Genie</Link>
          </div>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-[#25211e]">Account</h2>
          <div className="mt-3 flex flex-col gap-2 text-sm text-[#746b64]">
            <Link href="/orders" className="hover:text-[#e75b38]">Orders</Link>
            <Link href="/login" className="hover:text-[#e75b38]">Log in</Link>
            <Link href="/register" className="hover:text-[#e75b38]">Register</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-[#e5d8cc] px-5 py-5 text-center text-xs text-[#8a8179]">
        Twiggy · Food, made personal
      </div>
    </footer>
  );
}
