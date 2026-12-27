import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VoiceInput } from "@/components/chat/voice-input";
import { SavedPreferenceDraft } from "@/components/chat/saved-preference-draft";

afterEach(() => {
  Reflect.deleteProperty(window, "SpeechRecognition");
  Reflect.deleteProperty(window, "webkitSpeechRecognition");
  vi.unstubAllGlobals();
});

describe("voice input", () => {
  it("explains when speech recognition is unavailable", () => {
    Reflect.deleteProperty(window, "SpeechRecognition");
    Reflect.deleteProperty(window, "webkitSpeechRecognition");
    render(<VoiceInput onTranscript={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Voice input" }));
    expect(screen.getByRole("alert")).toHaveTextContent("unavailable");
  });

  it("adds speech to the draft without sending it", () => {
    const onTranscript = vi.fn();
    const start = vi.fn();

    class Recognition {
      static instance: Recognition;
      onresult?: (event: unknown) => void;
      start = start;
      stop = vi.fn();
      abort = vi.fn();
      constructor() { Recognition.instance = this; }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Recognition, configurable: true });
    render(<VoiceInput onTranscript={onTranscript} />);
    fireEvent.change(screen.getByLabelText("Voice input language"), { target: { value: "hi-IN" } });
    fireEvent.click(screen.getByRole("button", { name: "Voice input" }));
    expect(start).toHaveBeenCalledOnce();
    Recognition.instance.onresult?.({ resultIndex: 0, results: [[{ transcript: "veg khana" }]] });
    expect(onTranscript).toHaveBeenCalledWith("veg khana");
  });
});

describe("saved preferences", () => {
  it("drafts a request after the user selects saved preferences", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ data: {
        favoriteDishes: [], favoriteRestaurants: [], favoriteCuisines: ["Chinese"],
        typicalBudget: 300, spiceLevel: null,
      } }),
    }));
    const onDraft = vi.fn();
    render(<SavedPreferenceDraft onDraft={onDraft} disabled={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Use saved preferences" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Review before sending");
    expect(onDraft).toHaveBeenCalledWith(expect.stringContaining("Chinese"));
  });
});
