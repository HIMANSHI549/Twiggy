"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { WEATHER_CITIES, type WeatherCity } from "@/lib/weather-recommendations";

interface WeatherResult {
  city: string;
  temperature: number;
  description: string;
  cuisines: string[];
}

export function WeatherRecommendations({ initialCity }: { initialCity?: string }) {
  const [city, setCity] = useState<WeatherCity>(
    initialCity && Object.hasOwn(WEATHER_CITIES, initialCity) ? initialCity as WeatherCity : "Bengaluru",
  );
  const [result, setResult] = useState<WeatherResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadWeather() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
      if (!response.ok) throw new Error("Weather is currently unavailable.");
      setResult(await response.json() as WeatherResult);
    } catch {
      setError("Weather is currently unavailable. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 rounded-[1.75rem] border border-[#e5dacd] bg-[#f4ede6] p-5">
      <h2 className="font-semibold text-[#25211e]">Weather-inspired discovery</h2>
      <p className="mt-1 text-sm text-[#625a54]">Explore cuisines suited to the current local weather.</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <select aria-label="Weather city" value={city} disabled={loading}
          onChange={(event) => { setCity(event.target.value as WeatherCity); setResult(null); setError(null); }}
          className="rounded-full border border-[#ded3c8] bg-white px-4 py-2 text-sm">
          {Object.keys(WEATHER_CITIES).map((name) => <option key={name}>{name}</option>)}
        </select>
        <Button type="button" size="sm" disabled={loading} onClick={() => void loadWeather()}>
          {loading ? "Checking..." : "Get recommendations"}
        </Button>
      </div>
      {error ? <p role="alert" className="mt-3 text-sm text-[#a33d28]">{error}</p> : null}
      {result ? (
        <div className="mt-4 space-y-2">
          <p className="text-sm">{result.city}: {Math.round(result.temperature)} C. {result.description}.</p>
          <div className="flex flex-wrap gap-3">
            {result.cuisines.map((cuisine) => (
              <Link key={cuisine} href={`/restaurants?${new URLSearchParams({ city: result.city, cuisine, isOpen: "true" })}`}
                className="text-sm font-semibold text-[#b4422b] underline">
                Explore {cuisine}
              </Link>
            ))}
          </div>
          <a className="text-xs text-[#625a54]" href="https://open-meteo.com/">Weather by Open-Meteo</a>
        </div>
      ) : null}
    </section>
  );
}
