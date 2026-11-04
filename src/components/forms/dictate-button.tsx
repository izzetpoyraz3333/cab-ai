"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/*
 * Dictation for a text field using the browser's own speech recognition (Web Speech API).
 * Shown only where the browser supports it. Recognised text is appended to the field; audio
 * handling is the browser's (Chrome sends it to its speech service) — we never receive it.
 */

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};

/** Join dictated text onto existing text with a single space. */
export function appendDictation(current: string, text: string) {
  const t = text.trim();
  if (!t) return current;
  return current.trim() ? `${current.replace(/\s+$/, "")} ${t}` : t;
}

export function DictateButton({ onText, className }: { onText: (text: string) => void; className?: string }) {
  const { t, locale } = useI18n();
  const supported = useSyncExternalStore(noop, () => recognitionCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => () => rec.current?.stop(), []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = locale === "tr" ? "tr-TR" : "en-US";
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += e.results[i][0].transcript;
      if (text) onText(text);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? t.dictation.stop : t.dictation.start}
      title={listening ? t.dictation.stop : t.dictation.start}
      className={cn(
        "grid size-7 place-items-center rounded-md transition-colors",
        listening ? "animate-pulse bg-danger-soft text-danger" : "text-subtle hover:bg-surface-hover hover:text-text",
        className,
      )}
    >
      {listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
    </button>
  );
}
