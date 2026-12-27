import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/weather/route";

const request = () => new Request("http://localhost/api/weather?city=Bengaluru");
const forecast = { current: { temperature_2m: 24.5, weather_code: 3 } };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("weather route", () => {
  it("requests the documented forecast fields and returns recommendations", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(forecast));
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

  it("retries a transient upstream error", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json(forecast));
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith("Weather forecast request failed", expect.objectContaining({
      category: "http", upstreamStatus: 503, timeoutMs: 8000, attempt: 1,
    }));
  });

  it("returns 503 for a persistent upstream error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports timeouts without exposing request details", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = new AbortController();
    controller.abort();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("request timed out")));
    expect((await GET(request())).status).toBe(503);
    expect(warn).toHaveBeenCalledWith("Weather forecast request failed", expect.objectContaining({
      category: "timeout", timeoutMs: 8000, upstreamStatus: null,
    }));
  });

  it.each([
    ["malformed JSON", () => new Response("{", { status: 200 }), "invalid_json"],
    ["invalid schema", () => Response.json({ current: {} }), "invalid_schema"],
  ])("rejects %s", async (_label, makeResponse, category) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(makeResponse());
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request())).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("Weather forecast request failed", expect.objectContaining({ category }));
  });
});
