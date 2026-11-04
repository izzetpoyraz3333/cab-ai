"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Sparkles, Wand2 } from "lucide-react";
import { Turnstile } from "@/components/auth/turnstile";
import { AdPreviews } from "@/components/campaigns/ad-previews";
import { appendDictation, DictateButton } from "@/components/forms/dictate-button";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { translateValidation } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { CampaignOutput } from "@/lib/validation/campaign";
import { DEMO_PLATFORMS } from "@/lib/validation/demo";

type State =
  | { status: "idle" }
  | { status: "pending"; startedAt: number }
  | { status: "error"; message: string }
  | { status: "done"; content: CampaignOutput };

/**
 * Home-page live demo: a four-field brief generates a real campaign with the same prompt and
 * schema as Campaign Studio, shown in the ad previews. Limited per visitor and per day on the
 * server; nothing is saved.
 */
export function LiveDemo() {
  const { t, locale, fmt } = useI18n();
  const d = t.demo;
  const [state, setState] = useState<State>({ status: "idle" });
  const [product, setProduct] = useState("");
  const [audience, setAudience] = useState("");
  const [platform, setPlatform] = useState<(typeof DEMO_PLATFORMS)[number]>("instagram");
  const [language, setLanguage] = useState<"English" | "Turkish">(locale === "tr" ? "Turkish" : "English");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [elapsed, setElapsed] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const result = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "pending") return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - state.startedAt) / 1000)), 500);
    return () => clearInterval(id);
  }, [state]);

  function example() {
    setProduct(d.exampleProduct);
    setAudience(d.exampleAudience);
  }

  async function submit(form: HTMLFormElement) {
    const token = new FormData(form).get("captchaToken");
    setFieldErrors({});
    setElapsed(0);
    setState({ status: "pending", startedAt: Date.now() });
    try {
      const res = await fetch("/api/demo/campaign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product, audience, platform, language, captchaToken: typeof token === "string" ? token : undefined }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        content?: CampaignOutput;
        error?: { code?: string; fieldErrors?: Record<string, string> };
      };
      if (res.ok && json.ok && json.content) {
        setState({ status: "done", content: json.content });
        requestAnimationFrame(() => result.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        return;
      }
      const code = json.error?.code ?? "internal";
      if (code === "invalid_input" && json.error?.fieldErrors) {
        setFieldErrors(json.error.fieldErrors);
        setState({ status: "idle" });
        return;
      }
      const message =
        code === "rate_limited"
          ? d.limitVisitor
          : code === "quota_exceeded"
            ? d.limitDaily
            : code === "unauthorized"
              ? d.captcha
              : code === "ai_not_configured"
                ? d.notConfigured
                : d.busy;
      setState({ status: "error", message });
    } catch {
      setState({ status: "error", message: d.busy });
    } finally {
      setAttempt((n) => n + 1);
    }
  }

  const error = (k: string) => translateValidation(fieldErrors[k], t);
  const pending = state.status === "pending";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <form
        className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Wand2 className="size-4 text-accent-text" aria-hidden /> {d.formTitle}
          </p>
          <button type="button" onClick={example} className="text-xs text-accent-text hover:underline">
            {d.example}
          </button>
        </div>
        <Field label={d.product} htmlFor="demo-product" error={error("product")}>
          <div className="relative">
            <Textarea id="demo-product" rows={3} maxLength={200} value={product} onChange={(e) => setProduct(e.target.value)} placeholder={d.productPlaceholder} className="pr-10" />
            <DictateButton className="absolute right-2 bottom-2" onText={(text) => setProduct((p) => appendDictation(p, text).slice(0, 200))} />
          </div>
        </Field>
        <Field label={d.audience} htmlFor="demo-audience" error={error("audience")}>
          <Input id="demo-audience" maxLength={200} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder={d.audiencePlaceholder} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={d.platform} htmlFor="demo-platform">
            <Select id="demo-platform" value={platform} onChange={(e) => setPlatform(e.target.value as (typeof DEMO_PLATFORMS)[number])}>
              {DEMO_PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {t.options.platforms[p]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={d.language} htmlFor="demo-language">
            <Select id="demo-language" value={language} onChange={(e) => setLanguage(e.target.value as "English" | "Turkish")}>
              <option value="English">{t.options.languages.English}</option>
              <option value="Turkish">{t.options.languages.Turkish}</option>
            </Select>
          </Field>
        </div>
        <Turnstile resetKey={attempt} />
        <Button type="submit" size="lg" loading={pending} disabled={pending}>
          <Sparkles /> {pending ? fmt(d.generating, { s: elapsed }) : d.submit}
        </Button>
        <p className="text-center text-xs text-subtle">{d.fineprint}</p>
      </form>

      <div ref={result} className="min-w-0 scroll-mt-24" aria-live="polite">
        {state.status === "done" ? (
          <div className="animate-fade-in space-y-4">
            <AdPreviews content={state.content} />
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-medium tracking-wide text-subtle uppercase">{d.concept}</p>
              <p className="mt-1 text-lg font-semibold">{state.content.concept.name}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{state.content.concept.description}</p>
            </div>
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">{d.keepIt}</p>
              <Button asChild>
                <Link href="/register">
                  {d.signUp} <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong p-8 text-center",
              pending && "animate-pulse",
              state.status === "error" && "border-danger/50",
            )}
          >
            <div className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent-text">
              <Sparkles className="size-5" aria-hidden />
            </div>
            <p className="mt-4 font-semibold">{state.status === "error" ? d.errorTitle : pending ? d.pendingTitle : d.placeholderTitle}</p>
            <p className={cn("mt-1.5 max-w-sm text-sm", state.status === "error" ? "text-danger" : "text-muted")} role={state.status === "error" ? "alert" : undefined}>
              {state.status === "error" ? state.message : pending ? d.pendingBody : d.placeholderBody}
            </p>
            {state.status === "error" && (
              <Button asChild variant="secondary" size="sm" className="mt-4">
                <Link href="/register">{d.signUp}</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
