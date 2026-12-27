import { NextResponse } from "next/server";
import { z } from "zod";
import { WEATHER_CITIES, weatherRecommendation, type WeatherCity } from "@/lib/weather-recommendations";

export async function GET(request: Request) {
  const city = new URL(request.url).searchParams.get("city");
  if (!city || !Object.hasOwn(WEATHER_CITIES, city)) {
    return NextResponse.json({ error: "Choose a supported city." }, { status: 400 });
  }
  const [latitude, longitude] = WEATHER_CITIES[city as WeatherCity];
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: "temperature_2m,weather_code",
  }).toString();
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(8000), next: { revalidate: 600 },
    });
    if (!response.ok) throw new Error("Weather unavailable");
    const data = z.object({
      current: z.object({ temperature_2m: z.number(), weather_code: z.number().int() }),
    }).parse(await response.json());
    const { temperature_2m: temperature, weather_code: code } = data.current;
    return NextResponse.json({
      city, temperature, ...weatherRecommendation(temperature, code),
    });
  } catch {
    return NextResponse.json({ error: "Weather is currently unavailable." }, { status: 503 });
  }
}
