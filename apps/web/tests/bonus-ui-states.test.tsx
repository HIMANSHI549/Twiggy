import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { VoiceInput } from "@/components/chat/voice-input";
import { WeatherRecommendations } from "@/components/restaurants/weather-recommendations";

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, "SpeechRecognition");
});

describe("weather request states", () => {
  it("shows loading and handles an unavailable response", async () => {
    let finish!: (value: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
    render(<WeatherRecommendations />);
    fireEvent.click(screen.getByRole("button", { name: "Get recommendations" }));
    expect(screen.getByRole("button", { name: "Checking..." })).toBeDisabled();
    await act(async () => { finish(new Response(null, { status: 503 })); });
    expect(screen.getByRole("alert")).toHaveTextContent("unavailable");
  });
  it("renders the returned cuisine links", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ city: "Bengaluru", temperature: 18, description: "Cool weather", cuisines: ["Biryani"] }),
    }));
    render(<WeatherRecommendations />);
    fireEvent.click(screen.getByRole("button", { name: "Get recommendations" }));
    expect(await screen.findByRole("link", { name: "Explore Biryani" })).toHaveAttribute("href", expect.stringContaining("cuisine=Biryani"));
  });
});

describe("microphone permission", () => {
  it("explains a denied permission without adding a transcript", () => {
    const transcript = vi.fn();
    class Recognition {
      static instance: Recognition;
      onerror?: (event: { error: string }) => void;
      start = vi.fn();
      abort = vi.fn();
      constructor() { Recognition.instance = this; }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Recognition, configurable: true });
    render(<VoiceInput onTranscript={transcript} />);
    fireEvent.click(screen.getByRole("button", { name: "Voice input" }));
    act(() => Recognition.instance.onerror?.({ error: "not-allowed" }));
    expect(screen.getByRole("alert")).toHaveTextContent("microphone permission");
    expect(transcript).not.toHaveBeenCalled();
  });
});