"use client";

import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Coins, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { SuccessNote } from "@/components/campaigns/campaign-studio";
import { CancelledNotice, CostLine, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import type { ProjectOption } from "@/components/dashboard/asset-toolbar";
import { aspectRatios, imageStyles, lightingOptions, platforms } from "@/config/options";
import { useGeneration } from "@/hooks/use-generation";
import { useI18n } from "@/i18n/client";
import { visualInputSchema, visualOutputSchema, type VisualFormValues, type VisualInput, type VisualOutput } from "@/lib/validation/visual";
import { VisualResult } from "./visual-result";

const parseVisual = (content: unknown): VisualOutput | null => {
  const parsed = visualOutputSchema.safeParse(content);
  return parsed.success ? parsed.data : null;
};

type VisualLabProps = {
  brands: { id: string; name: string }[];
  projects: ProjectOption[];
  cost: number | null;
  remaining: number | null;
  configured: boolean;
  initial?: Partial<VisualFormValues>;
};

export function VisualLab({ brands, projects, cost, remaining, configured, initial }: VisualLabProps) {
  const { t } = useI18n();
  const v = t.visual;
  const o = t.options;
  const resultRef = useRef<HTMLDivElement>(null);
  const { state, generate, retry, cancel } = useGeneration<VisualInput, VisualOutput>("/api/generate/visual-prompt", parseVisual);
  const form = useForm<VisualFormValues, unknown, VisualInput>({
    resolver: zodResolver(visualInputSchema),
    defaultValues: {
      description: "",
      style: "Photorealistic",
      aspectRatio: "1:1",
      platform: "",
      composition: "",
      lighting: "",
      mood: "",
      negative: "",
      brandId: "",
      projectId: "",
      ...initial,
    },
  });
  const { register, handleSubmit, formState } = form;
  const err = (k: keyof VisualFormValues) => formState.errors[k]?.message;
  const pending = state.status === "pending";
  const insufficient = cost !== null && remaining !== null && remaining < cost;

  async function submit(values: VisualInput) {
    const result = await generate(values);
    if (result.status === "error" && result.error.fieldErrors) {
      for (const [name, message] of Object.entries(result.error.fieldErrors)) {
        if (name in form.getValues()) form.setError(name as keyof VisualFormValues, { message });
      }
    }
    resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => void handleSubmit(submit)(event);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <Card className="h-fit p-5 xl:sticky xl:top-6">
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-busy={pending}>
          <fieldset disabled={pending} className="contents">
            <Field label={v.describe} htmlFor="description" error={err("description")}>
              <Textarea {...describedBy("description", err("description"))} {...register("description")} rows={4} placeholder={v.describePlaceholder} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={v.style} htmlFor="style">
                <Select id="style" {...register("style")}>
                  {imageStyles.map((x) => (
                    <option key={x} value={x}>
                      {o.styles[x]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={v.ratio} htmlFor="aspectRatio">
                <Select id="aspectRatio" {...register("aspectRatio")}>
                  {aspectRatios.map((r) => (
                    <option key={r.value} value={r.value}>
                      {o.ratios[r.value]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={v.lighting} htmlFor="lighting" optional>
                <Select id="lighting" {...register("lighting")}>
                  <option value="">{v.letVyraDecide}</option>
                  {lightingOptions.map((x) => (
                    <option key={x} value={x}>
                      {o.lighting[x]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={v.platform} htmlFor="platform" optional>
                <Select id="platform" {...register("platform")}>
                  <option value="">{v.any}</option>
                  {platforms.map((p) => (
                    <option key={p.value} value={p.value}>
                      {o.platforms[p.value]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={v.composition} htmlFor="composition" optional error={err("composition")}>
              <Input id="composition" {...register("composition")} placeholder={v.compositionPlaceholder} />
            </Field>
            <Field label={v.mood} htmlFor="mood" optional error={err("mood")}>
              <Input id="mood" {...register("mood")} placeholder={v.moodPlaceholder} />
            </Field>
            <Field label={v.avoid} htmlFor="negative" optional hint={v.avoidHint} error={err("negative")}>
              <Input {...describedBy("negative", err("negative"), v.avoidHint)} {...register("negative")} placeholder={v.avoidPlaceholder} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={v.brand} htmlFor="v-brand" optional>
                <Select id="v-brand" {...register("brandId")}>
                  <option value="">{t.common.none}</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={v.project} htmlFor="v-project" optional>
                <Select id="v-project" {...register("projectId")}>
                  <option value="">{t.common.none}</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </fieldset>
          <div className="mt-1 flex flex-col gap-2 border-t border-border pt-4">
            <Button type="submit" size="lg" loading={pending} disabled={!configured || insufficient}>
              <Wand2 /> {v.build}
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-subtle">
              <Coins className="size-3.5 shrink-0" aria-hidden />
              <CostLine cost={cost} remaining={remaining} />
            </p>
            {!configured && <p className="text-center text-xs text-warning">{t.generation.notConfigured}</p>}
            {insufficient && <p className="text-center text-xs text-warning">{t.generation.insufficient}</p>}
          </div>
        </form>
      </Card>
      <div ref={resultRef} className="min-w-0 scroll-mt-6">
        {state.status === "idle" && (
          <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-border-strong p-8 text-center">
            <Wand2 className="size-6 text-accent-text" aria-hidden />
            <h2 className="mt-4 font-semibold">{v.placeholderTitle}</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted">{v.placeholderBody}</p>
          </div>
        )}
        {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label={v.composing} />}
        {state.status === "cancelled" && <CancelledNotice />}
        {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
        {state.status === "success" && (
          <div className="animate-fade-in">
            <SuccessNote replayed={state.result.replayed} units={state.result.units} />
            <VisualResult
              key={state.result.assetId}
              assetId={state.result.assetId}
              content={state.result.content}
              isFavorite={false}
              projectId={form.getValues("projectId") || null}
              projects={projects}
              afterDelete="/dashboard/visual-lab"
            />
          </div>
        )}
      </div>
    </div>
  );
}
