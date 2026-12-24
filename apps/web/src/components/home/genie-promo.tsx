import Link from "next/link";
import { MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export function GeniePromo() {
  return (
    <section className="overflow-hidden rounded-[2.25rem] bg-[#302925] px-6 py-10 text-white sm:px-10 lg:px-14 lg:py-14">
      <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-[#ffb19d]">
            <Sparkles size={17} />
            Meet Genie
          </div>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            Ask for dinner in your own words.
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-[#d8cec8] sm:text-base">
            The future Twiggy experience combines discovery, dietary preferences,
            cart decisions and conversational ordering in one assistant.
          </p>
        </div>
        <Link href="/chat">
          <Button
            variant="secondary"
            size="lg"
            className="border-white/10 bg-white text-[#302925] hover:bg-[#f8eee8]"
          >
            <MessageCircle size={18} className="mr-2" />
            Preview Genie
          </Button>
        </Link>
      </div>
    </section>
  );
}
