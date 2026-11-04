"use client";

import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CheckCircle2, Coins, ShieldCheck } from "lucide-react";
import { SuccessNote } from "@/components/campaigns/campaign-studio";
import { CancelledNotice, CostLine, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Alert, Badge, Card } from "@/components/ui/surfaces";
import { useGeneration } from "@/hooks/use-generation";
import { useI18n } from "@/i18n/client";
import { brandCheckInputSchema, brandCheckResultSchema, type BrandCheckFormValues, type BrandCheckInput, type BrandCheckResult } from "@/lib/validation/brand-check";
import { cn } from "@/lib/utils";

const parse = (content: unknown) => {
  const r = brandCheckResultSchema.safeParse(content);
  return r.success ? r.data : null;
};

export function BrandCheck({
  brands,
  cost,
  remaining,
  configured,
  initialBrand,
}: {
  brands: { id: string; name: string }[];
  cost: number | null;
  remaining: number | null;
  configured: boolean;
  initialBrand?: string;
}) {
  const { t } = useI18n();
  const b = t.brandCheck;
  const resultRef = useRef<HTMLDivElement>(null);
  const { state, generate, retry, cancel } = useGeneration<BrandCheckInput, BrandCheckResult>("/api/generate/brand-check", parse);
  const form = useForm<BrandCheckFormValues, unknown, BrandCheckInput>({
    resolver: zodResolver(brandCheckInputSchema),
    defaultValues: { brandId: initialBrand ?? brands[0]?.id ?? "", text: "", channel: "" },
  });
  const err = (k: keyof BrandCheckFormValues) => form.formState.errors[k]?.message;
  const pending = state.status === "pending";
  const insufficient = cost !== null && remaining !== null && remaining < cost;

  async function submit(values: BrandCheckInput) {
    await generate(values);
    resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (brands.length === 0) {
    return (
      <Alert tone="info">
        <ShieldCheck />
        <p>{b.needBrand}</p>
      </Alert>
    );
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <Card className="h-fit p-5 xl:sticky xl:top-6">
        <form onSubmit={(e) => void form.handleSubmit(submit)(e)} className="flex flex-col gap-4" noValidate aria-busy={pending}>
          <fieldset disabled={pending} className="contents">
            <Field label={b.brand} htmlFor="brandId" error={err("brandId")}>
              <Select id="brandId" {...form.register("brandId")}>
                {brands.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={b.text} htmlFor="text" error={err("text")} hint={b.textHint}>
              <Textarea {...describedBy("text", err("text"), b.textHint)} {...form.register("text")} rows={10} maxLength={4000} placeholder={b.textPlaceholder} />
            </Field>
            <Field label={b.channel} htmlFor="channel" optional error={err("channel")}>
              <Input id="channel" {...form.register("channel")} placeholder={b.channelPlaceholder} />
            </Field>
          </fieldset>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <Button type="submit" size="lg" loading={pending} disabled={!configured || insufficient}>
              <ShieldCheck /> {b.check}
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-subtle">
              <Coins className="size-3.5 shrink-0" aria-hidden />
              <CostLine cost={cost} remaining={remaining} />
            </p>
            {!configured && <p className="text-center text-xs text-warning">{t.generation.notConfigured}</p>}
          </div>
        </form>
      </Card>
      <div ref={resultRef} className="min-w-0 scroll-mt-6">
        {state.status === "idle" && (
          <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-border-strong p-8 text-center">
            <ShieldCheck className="size-6 text-accent-text" aria-hidden />
            <h2 className="mt-4 font-semibold">{b.placeholderTitle}</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted">{b.placeholderBody}</p>
          </div>
        )}
        {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label={b.checking} />}
        {state.status === "cancelled" && <CancelledNotice />}
        {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
        {state.status === "success" && (
          <div className="animate-fade-in">
            <SuccessNote replayed={state.result.replayed} units={state.result.units} />
            <BrandCheckReport result={state.result.content} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Shared by the tool and the library viewer. */
export function BrandCheckReport({ result }: { result: BrandCheckResult }) {
  const { t } = useI18n();
  const b = t.brandCheck;
  const tone = result.score >= 80 ? "success" : result.score >= 60 ? "warning" : "danger";
  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div
          className={cn(
            "grid size-20 shrink-0 place-items-center rounded-full border-4 text-2xl font-semibold",
            tone === "success" ? "border-success text-success" : tone === "warning" ? "border-warning text-warning" : "border-danger text-danger",
          )}
          role="img"
          aria-label={`${b.score}: ${result.score}/100`}
        >
          {result.score}
        </div>
        <div className="min-w-0">
          <p className="text-xs text-subtle">{result.brandName}</p>
          <p className="mt-1 font-medium">{result.verdict}</p>
          <p className="mt-1 text-sm text-muted">{result.toneMatch}</p>
        </div>
      </Card>

      {result.forbiddenFound.length > 0 && (
        <Alert tone="danger">
          <AlertTriangle />
          <div>
            <p className="font-medium">{b.forbiddenTitle}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {result.forbiddenFound.map((p) => (
                <Badge key={p} tone="danger">
                  {p}
                </Badge>
              ))}
            </div>
          </div>
        </Alert>
      )}

      {result.strengths.length > 0 && (
        <Card className="p-5">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{b.strengths}</h3>
          <ul className="mt-3 space-y-1.5 text-sm">
            {result.strengths.map((s, i) => (
              <li key={i} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> {s}
              </li>
            ))}
          </ul>
          {result.preferredUsed.length > 0 && (
            <p className="mt-3 text-xs text-subtle">
              {b.preferredUsed}: {result.preferredUsed.join(", ")}
            </p>
          )}
        </Card>
      )}

      {result.issues.length > 0 && (
        <Card className="p-5">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{b.issues}</h3>
          <ol className="mt-3 space-y-3">
            {result.issues.map((x, i) => (
              <li key={i} className="rounded-lg bg-bg-subtle p-3 text-sm">
                <p className="font-medium">“{x.quote}”</p>
                <p className="mt-1 text-muted">{x.problem}</p>
                <p className="mt-1 text-accent-text">→ {x.suggestion}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Card className="p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{b.rewrite}</h3>
          <CopyButton value={result.rewrite} label={b.rewrite} />
        </div>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{result.rewrite}</p>
      </Card>
    </div>
  );
}
