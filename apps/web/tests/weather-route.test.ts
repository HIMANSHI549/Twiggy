import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let GET: typeof import("@/app/api/weather/route").GET;
const request = (city = "Bengaluru") => new Request("http://localhost/api/weather?city=" + city);
const forecast = { current: { temperature_2m: 24.5, weather_code: 3 } };
const success = () => Response.json(forecast);
const start = Date.parse("2026-12-27T12:00:00Z");

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
  ({ GET } = await import("@/app/api/weather/route"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("weather route", () => {
  it("requests the documented forecast fields and returns recommendations", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success());
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      city: "Bengaluru", temperature: 24.5, description: "Mild weather",
    });
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: "12.97", longitude: "77.59", current: "temperature_2m,weather_code",
    });
  });

  it("serves fresh cache hits independently per city", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => success());
    vi.stubGlobal("fetch", fetchMock);
    await GET(request());
    vi.setSystemTime(start + 15 * 60 * 1000 - 1);
    expect((await GET(request())).status).toBe(200);
    await GET(request("Mumbai"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent requests for the same city", async () => {
    let resolveFetch!: (response: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    const first = GET(request());
    const second = GET(request());
    const third = GET(request());
    expect(fetchMock).toHaveBeenCalledOnce();
    resolveFetch(success());
    const responses = await Promise.all([first, second, third]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(await responses[0].json()).toEqual(await responses[1].json());
  });

  it("refreshes after the 15-minute TTL", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(success()).mockResolvedValueOnce(
      Response.json({ current: { temperature_2m: 31, weather_code: 0 } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await GET(request());
    vi.setSystemTime(start + 15 * 60 * 1000);
    expect(await (await GET(request())).json()).toMatchObject({ temperature: 31 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("serves stale data on failure without extending its lifetime", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValueOnce(success())
      .mockImplementation(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const original = await (await GET(request())).json();
    vi.setSystemTime(start + 15 * 60 * 1000);
    expect(await (await GET(request())).json()).toEqual(original);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.setSystemTime(start + 24 * 60 * 60 * 1000);
    expect((await GET(request())).status).toBe(503);
  });

  it("honors 429 Retry-After across cities without retrying", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, {
      status: 429, headers: { "Retry-After": "120" },
    })).mockResolvedValueOnce(success());
    vi.stubGlobal("fetch", fetchMock);
    const limited = await GET(request());
    expect(limited.status).toBe(503);
    expect(limited.headers.get("Retry-After")).toBe("120");
    expect((await GET(request("Mumbai"))).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledOnce();
    vi.setSystemTime(start + 120_000);
    expect((await GET(request("Mumbai"))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("accepts an HTTP-date Retry-After and serves stale data during cooldown", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValueOnce(success()).mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { "Retry-After": new Date(start + 1_200_000).toUTCString() } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const original = await (await GET(request())).json();
    vi.setSystemTime(start + 900_000);
    expect(await (await GET(request())).json()).toEqual(original);
    expect(await (await GET(request())).json()).toEqual(original);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses a default cooldown when Retry-After is absent", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).headers.get("Retry-After")).toBe("60");
    await GET(request());
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("retries transient network errors and 5xx responses only once", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(success());
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).status).toBe(503);
    expect((await GET(request())).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("reports timeouts and does not cache failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = new AbortController();
    controller.abort();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    const fetchMock = vi.fn().mockRejectedValue(new Error("timeout"));
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).status).toBe(503);
    expect((await GET(request())).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledWith("Weather forecast request failed", expect.objectContaining({
      category: "timeout", timeoutMs: 8000, upstreamStatus: null,
    }));
  });

  it.each([
    ["malformed JSON", () => new Response("{", { status: 200 }), "invalid_json"],
    ["invalid schema", () => Response.json({ current: {} }), "invalid_schema"],
  ] as const)("rejects %s", async (_label, makeResponse, category) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockImplementation(async () => makeResponse());
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("Weather forecast request failed", expect.objectContaining({ category }));
  });

  it("rejects unsupported cities before fetching", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request("Unknown"))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
