"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShoppingBag, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useCart } from "@/components/cart/cart-provider";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const links = [
  { href: "/restaurants", label: "Restaurants" },
  { href: "/chat", label: "Ask Genie" },
  { href: "/groups", label: "Groups" },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { status, user, logout } = useAuth();
  const { cart, status: cartStatus } = useCart();
  const itemCount = cart?.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  ) ?? 0;

  return (
    <header className="sticky top-0 z-50 border-b border-[#eadfd6]/80 bg-[#fbf7f1]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                pathname.startsWith(link.href)
                  ? "bg-[#efe5da] text-[#25211e]"
                  : "text-[#625a54] hover:bg-[#f2ebe4] hover:text-[#25211e]",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {status === "loading" ? (
            <span className="h-9 w-28 animate-pulse rounded-full bg-[#eadfd6]" />
          ) : status === "authenticated" && user ? (
            <>
              <Link
                href="/cart"
                className="relative grid h-10 w-10 place-items-center rounded-full border border-[#ded3c8] bg-white text-[#625a54]"
                aria-label={`Cart with ${itemCount} items`}
              >
                <ShoppingBag size={18} />
                {cartStatus === "ready" && itemCount > 0 ? (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#e75b38] px-1 text-[10px] font-bold text-white">
                    {itemCount}
                  </span>
                ) : null}
              </Link>
              <Link href="/orders" className="rounded-full px-4 py-2 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]">
                Orders
              </Link>
              <Link href="/profile" className="rounded-full px-4 py-2 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]">
                {user.name}
              </Link>
              <Button variant="secondary" size="sm" onClick={() => void logout()}>
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-full px-4 py-2 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]">
                Log in
              </Link>
              <Link href="/register">
                <Button size="sm">Get started</Button>
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="grid h-10 w-10 place-items-center rounded-full border border-[#ded3c8] bg-white text-[#25211e] md:hidden"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open ? (
        <div className="border-t border-[#eadfd6] bg-[#fbf7f1] px-5 py-5 md:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-2xl px-4 py-3 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]"
              >
                {link.label}
              </Link>
            ))}
            {status === "authenticated" && user ? (
              <>
                <Link
                  href="/cart"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]"
                >
                  Cart ({itemCount})
                </Link>
                <Link
                  href="/orders"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]"
                >
                  Orders
                </Link>
                <Link
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]"
                >
                  {user.name}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setOpen(false);
                  }}
                  className="rounded-2xl px-4 py-3 text-left text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 text-sm font-semibold text-[#625a54] hover:bg-[#f2ebe4]"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="mt-2 flex items-center justify-center gap-2 rounded-full bg-[#e75b38] px-5 py-3 text-sm font-semibold text-white"
                >
                  <Sparkles size={16} />
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
