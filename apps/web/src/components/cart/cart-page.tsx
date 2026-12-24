"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingIndicator } from "@/components/ui/loading-indicator";

export function CartPage() {
  const {
    cart,
    status,
    error,
    refresh,
    updateItem,
    removeItem,
    clear,
  } = useCart();

  if (status === "loading") {
    return (
      <div className="py-20">
        <LoadingIndicator label="Loading your cart…" />
      </div>
    );
  }
  if (status === "unauthenticated") {
    return (
      <EmptyState
        title="Sign in to view your cart"
        description="Your cart is tied to your authenticated Twiggy account."
        action={
          <Link href="/login">
            <Button>Log in</Button>
          </Link>
        }
      />
    );
  }
  if (error && !cart) {
    return (
      <div className="space-y-4">
        <ErrorState title="Cart unavailable" description={error} />
        <Button variant="secondary" onClick={() => void refresh()}>
          Retry
        </Button>
      </div>
    );
  }
  if (!cart || cart.items.length === 0) {
    return (
      <div className="space-y-4">
        {error ? <ErrorState title="Cart update failed" description={error} /> : null}
        <EmptyState
          title="Your cart is empty"
          description="Browse a restaurant and add a dish to start your order."
          action={
            <Link href="/restaurants">
              <Button>Browse restaurants</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-4">
        {error ? (
          <div role="alert" className="rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-4 text-sm text-[#7d4d42]">
            {error}
          </div>
        ) : null}
        {cart.validationWarnings.length > 0 ? (
          <div role="alert" className="rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-4 text-sm text-[#7d4d42]">
            <p className="font-semibold">
              Review these backend validation warnings before previewing:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {cart.validationWarnings.map((warning, index) => (
                <li key={`${warning.code}-${warning.dishId ?? index}`}>
                  {warning.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {cart.items.map((item) => (
          <article
            key={item.dishId}
            className="rounded-[1.5rem] border border-[#e5dacd] bg-white p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-[#25211e]">
                  {item.name}
                </h2>
                <p className="mt-1 text-sm text-[#746b64]">
                  {item.restaurant.name} · {item.restaurant.city}
                </p>
                <p className="mt-2 text-sm font-semibold text-[#25211e]">
                  ₹{item.unitPrice} each
                </p>
                {item.allergens.length > 0 ? (
                  <p className="mt-2 text-xs text-[#746b64]">
                    Allergens: {item.allergens.join(", ")}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[#9a4b35]">
                    Allergen details unavailable
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    void updateItem(item.dishId, item.quantity - 1)
                  }
                  disabled={item.quantity <= 1}
                  aria-label={`Decrease ${item.name} quantity`}
                  className="grid h-9 w-9 place-items-center rounded-full border border-[#ded3c8] disabled:opacity-40"
                >
                  <Minus size={15} />
                </button>
                <span className="min-w-6 text-center text-sm font-semibold">
                  {item.quantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void updateItem(item.dishId, item.quantity + 1)
                  }
                  disabled={item.quantity >= 99}
                  aria-label={`Increase ${item.name} quantity`}
                  className="grid h-9 w-9 place-items-center rounded-full border border-[#ded3c8] disabled:opacity-40"
                >
                  <Plus size={15} />
                </button>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#eadfd6] pt-4">
              <span className="text-sm font-semibold">₹{item.lineTotal}</span>
              <button
                type="button"
                onClick={() => void removeItem(item.dishId)}
                className="flex items-center gap-2 text-xs font-semibold text-[#b4422b]"
              >
                <Trash2 size={14} />
                Remove
              </button>
            </div>
          </article>
        ))}
      </div>

      <aside className="h-fit rounded-[1.75rem] border border-[#e5dacd] bg-[#f4ede6] p-6">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <ShoppingBag size={19} />
          Order summary
        </div>
        <dl className="mt-6 space-y-3 text-sm">
          <div className="flex justify-between text-[#746b64]">
            <dt>Subtotal</dt>
            <dd>₹{cart.subtotal}</dd>
          </div>
          <div className="flex justify-between text-[#746b64]">
            <dt>Delivery fee</dt>
            <dd>₹{cart.deliveryFee}</dd>
          </div>
          <div className="flex justify-between border-t border-[#e0d1c4] pt-3 text-base font-semibold">
            <dt>Total</dt>
            <dd>₹{cart.total}</dd>
          </div>
        </dl>
        <Link href="/checkout" className="mt-6 block">
          <Button className="w-full" size="lg">Proceed to preview</Button>
        </Link>
        <Link
          href="/restaurants"
          className="mt-4 block text-center text-sm font-semibold text-[#e75b38]"
        >
          Continue browsing
        </Link>
        <button
          type="button"
          onClick={() => void clear()}
          className="mt-5 w-full text-xs font-semibold text-[#746b64] hover:text-[#b4422b]"
        >
          Clear cart
        </button>
      </aside>
    </div>
  );
}
