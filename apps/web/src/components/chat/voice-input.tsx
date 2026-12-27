"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface SpeechSession {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechSession;
  webkitSpeechRecognition?: new () => SpeechSession;
};

export function VoiceInput({ onTranscript, disabled = false }: {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}) {
  const recognition = useRef<SpeechSession | null>(null);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => recognition.current?.abort(), []);

  function toggleListening() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const browser = window as SpeechWindow;
    const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Voice input is unavailable in this browser. You can still type your message.");
      return;
    }
    const session = new Recognition();
    session.lang = language;
    session.continuous = false;
    session.interimResults = false;
    session.onresult = (event) => {
      const parts: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i]?.[0]?.transcript;
        if (text) parts.push(text);
      }
      if (parts.length) onTranscript(parts.join(" ").trim());
    };
    session.onerror = (event) => {
      if (event.error !== "aborted") setError("Voice input failed. Check microphone permission and try again.");
      recognition.current = null;
      setListening(false);
    };
    session.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    setError(null);
    recognition.current = session;
    try {
      session.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setListening(false);
      setError("Voice input could not start. Please try again.");
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={disabled && !listening}
          onClick={toggleListening} aria-pressed={listening}>
          {listening ? <MicOff size={15} className="mr-2" /> : <Mic size={15} className="mr-2" />}
          {listening ? "Stop listening" : "Voice input"}
        </Button>
        <select aria-label="Voice input language" value={language} disabled={listening}
          onChange={(event) => setLanguage(event.target.value)}
          className="rounded-full border border-[#ded3c8] bg-white px-3 py-2 text-xs">
          <option value="en-IN">English (India)</option>
          <option value="hi-IN">Hindi (India)</option>
        </select>
      </div>
      {error ? <p role="alert" className="text-xs text-[#a33d28]">{error}</p> : null}
    </div>
  );
}
