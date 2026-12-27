import { NextResponse } from "next/server";
import { z } from "zod";
import { WEATHER_CITIES, weatherRecommendation, type WeatherCity } from "@/lib/weather-recommendations";

const FORECAST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const STALE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RETRY_MS = 60 * 1000;
const forecastSchema = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number().int() }),
});

type WeatherResult = { city: WeatherCity; temperature: number } & ReturnType<typeof weatherRecommendation>;
type FailureCategory = "http" | "timeout" | "network" | "invalid_json" | "invalid_schema";

// Temporary, per-process cache. Restarts clear it. Only validated cities can
// enter either map, so both are bounded by the number of supported cities.
const cache = new Map<WeatherCity, { data: WeatherResult; savedAt: number }>();
const inFlight = new Map<WeatherCity, Promise<WeatherResult | undefined>>();
// Open-Meteo can rate-limit a shared outbound IP across all cities.
let retryNotBefore = 0;

function reportFailure(category: FailureCategory, attempt: number, started: number, status?: number) {
  console.warn("Weather forecast request failed", {
    category, attempt, upstreamStatus: status ?? null,
    timeoutMs: FORECAST_TIMEOUT_MS,
    elapsedMs: Math.round(performance.now() - started),
  });
}

function retryDelay(header: string | null, now: number) {
  if (!header) return DEFAULT_RETRY_MS;
  const value = header.trim();
  if (/^\d+$/.test(value)) {
    const delay = Number(value) * 1000;
    return Number.isFinite(delay) && delay <= Number.MAX_SAFE_INTEGER - now
      ? Math.max(1000, delay) : DEFAULT_RETRY_MS;
  }
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(1000, date - now) : DEFAULT_RETRY_MS;
}

async function loadForecast(city: WeatherCity): Promise<WeatherResult | undefined> {
  const [latitude, longitude] = WEATHER_CITIES[city];
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: "temperature_2m,weather_code",
  }).toString();

  for (let attempt = 1; attempt <= 2; attempt++) {
    // Another city may have received a 429 while this request was in flight.
    if (Date.now() < retryNotBefore) return undefined;
    const started = performance.now();
    const signal = AbortSignal.timeout(FORECAST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url, { signal, cache: "no-store" });
    } catch {
      reportFailure(signal.aborted ? "timeout" : "network", attempt, started);
      continue;
    }
    if (!response.ok) {
      reportFailure("http", attempt, started, response.status);
      if (response.status === 429) {
        const now = Date.now();
        retryNotBefore = Math.max(retryNotBefore, now + retryDelay(response.headers.get("Retry-After"), now));
        return undefined;
      }
      if ([500, 502, 503, 504].includes(response.status)) continue;
      return undefined;
    }
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      reportFailure(signal.aborted ? "timeout" : "invalid_json", attempt, started, response.status);
      if (signal.aborted) continue;
      return undefined;
    }
    const parsed = forecastSchema.safeParse(json);
    if (!parsed.success) {
      reportFailure("invalid_schema", attempt, started, response.status);
      return undefined;
    }
    const { temperature_2m: temperature, weather_code: code } = parsed.data.current;
    return { city, temperature, ...weatherRecommendation(temperature, code) };
  }
  return undefined;
}

export async function GET(request: Request) {
  const city = new URL(request.url).searchParams.get("city");
  if (!city || !Object.hasOwn(WEATHER_CITIES, city)) {
    return NextResponse.json({ error: "Choose a supported city." }, { status: 400 });
  }
  const key = city as WeatherCity;
  const entry = cache.get(key);
  const age = entry ? Date.now() - entry.savedAt : Infinity;
  if (entry && age < CACHE_TTL_MS) return NextResponse.json(entry.data);
  if (entry && age >= STALE_TTL_MS) cache.delete(key);

  let task = inFlight.get(key);
  if (!task && Date.now() >= retryNotBefore) {
    task = loadForecast(key).then((data) => {
      if (data) cache.set(key, { data, savedAt: Date.now() });
      return data;
    }).finally(() => { inFlight.delete(key); });
    inFlight.set(key, task);
  }
  const data = task ? await task : undefined;
  if (data) return NextResponse.json(data);

  // Recheck age after the upstream attempt, without extending the stale TTL.
  const stale = cache.get(key);
  if (stale && Date.now() - stale.savedAt < STALE_TTL_MS) return NextResponse.json(stale.data);
  if (stale) cache.delete(key);
  const headers = retryNotBefore > Date.now()
    ? { "Retry-After": String(Math.ceil((retryNotBefore - Date.now()) / 1000)) } : undefined;
  return NextResponse.json({ error: "Weather is currently unavailable." }, { status: 503, headers });
}
