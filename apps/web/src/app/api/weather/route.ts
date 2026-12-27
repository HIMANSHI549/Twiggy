import { NextResponse } from "next/server";
import { z } from "zod";
import { WEATHER_CITIES, weatherRecommendation, type WeatherCity } from "@/lib/weather-recommendations";

const FORECAST_TIMEOUT_MS = 8000;
const forecastSchema = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number().int() }),
});

type FailureCategory = "http" | "timeout" | "network" | "invalid_json" | "invalid_schema";

function reportFailure(category: FailureCategory, attempt: number, started: number, status?: number) {
  console.warn("Weather forecast request failed", {
    category,
    attempt,
    upstreamStatus: status ?? null,
    timeoutMs: FORECAST_TIMEOUT_MS,
    elapsedMs: Math.round(performance.now() - started),
  });
}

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
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = performance.now();
    const signal = AbortSignal.timeout(FORECAST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url, { signal, next: { revalidate: 600 } });
    } catch {
      reportFailure(signal.aborted ? "timeout" : "network", attempt, started);
      continue;
    }
    if (!response.ok) {
      reportFailure("http", attempt, started, response.status);
      if ([502, 503, 504].includes(response.status)) continue;
      break;
    }
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      reportFailure(signal.aborted ? "timeout" : "invalid_json", attempt, started, response.status);
      if (signal.aborted) continue;
      break;
    }
    const parsed = forecastSchema.safeParse(json);
    if (!parsed.success) {
      reportFailure("invalid_schema", attempt, started, response.status);
      break;
    }
    const { temperature_2m: temperature, weather_code: code } = parsed.data.current;
    return NextResponse.json({ city, temperature, ...weatherRecommendation(temperature, code) });
  }
  return NextResponse.json({ error: "Weather is currently unavailable." }, { status: 503 });
}
