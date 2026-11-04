"use client";

import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Box, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { SuccessNote } from "@/components/campaigns/campaign-studio";
import { CancelledNotice, CostLine, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import type { ProjectOption } from "@/components/dashboard/asset-toolbar";
import { useGeneration } from "@/hooks/use-generation";
import { useI18n } from "@/i18n/client";
import {
  SCENE_ENVIRONMENTS,
  SCENE_STYLES,
  sceneInputSchema,
  sceneOutputSchema,
  type SceneFormValues,
  type SceneInput,
  type SceneOutput,
} from "@/lib/validation/scene3d";
import { SceneResult } from "./scene-result";

const parseScene = (content: unknown): SceneOutput | null => {
  const parsed = sceneOutputSchema.safeParse(content);
  return parsed.success ? parsed.data : null;
};

type SceneLabProps = {
  brands: { id: string; name: string }[];
  projects: ProjectOption[];
  cost: number | null;
  remaining: number | null;
  configured: boolean;
  initial?: Partial<SceneFormValues>;
};

export function SceneLab({ brands, projects, cost, remaining, configured, initial }: SceneLabProps) {
  const { t } = useI18n();
  const s = t.scene;
  const resultRef = useRef<HTMLDivElement>(null);
  const { state, generate, retry, cancel } = useGeneration<SceneInput, SceneOutput>("/api/generate/scene-3d", parseScene);
  const form = useForm<SceneFormValues, unknown, SceneInput>({
    resolver: zodResolver(sceneInputSchema),
    defaultValues: { description: "", style: "Realistic", environment: "studio", palette: "", brandId: "", projectId: "", ...initial },
  });
  const { register, handleSubmit, formState } = form;
  const err = (k: keyof SceneFormValues) => formState.errors[k]?.message;
  const pending = state.status === "pending";
  const insufficient = cost !== null && remaining !== null && remaining < cost;

  async function submit(values: SceneInput) {
    const result = await generate(values);
    if (result.status === "error" && result.error.fieldErrors) {
      for (const [name, message] of Object.entries(result.error.fieldErrors)) {
        if (name in form.getValues()) form.setError(name as keyof SceneFormValues, { message });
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
            <Field label={s.describe} htmlFor="description" error={err("description")}>
              <Textarea {...describedBy("description", err("description"))} {...register("description")} rows={4} placeholder={s.describePlaceholder} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={s.style} htmlFor="style">
                <Select id="style" {...register("style")}>
                  {SCENE_STYLES.map((x) => (
                    <option key={x} value={x}>
                      {s.styles[x]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={s.environment} htmlFor="environment">
                <Select id="environment" {...register("environment")}>
                  {SCENE_ENVIRONMENTS.map((x) => (
                    <option key={x} value={x}>
                      {s.environments[x]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={s.palette} htmlFor="palette" optional error={err("palette")}>
              <Input id="palette" {...register("palette")} placeholder={s.palettePlaceholder} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={s.brand} htmlFor="s-brand" optional>
                <Select id="s-brand" {...register("brandId")}>
                  <option value="">{t.common.none}</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={s.project} htmlFor="s-project" optional>
                <Select id="s-project" {...register("projectId")}>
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
              <Box /> {s.build}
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
            <Box className="size-6 text-accent-text" aria-hidden />
            <h2 className="mt-4 font-semibold">{s.placeholderTitle}</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted">{s.placeholderBody}</p>
          </div>
        )}
        {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label={s.composing} />}
        {state.status === "cancelled" && <CancelledNotice />}
        {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
        {state.status === "success" && (
          <div className="animate-fade-in">
            <SuccessNote replayed={state.result.replayed} units={state.result.units} />
            <SceneResult
              key={state.result.assetId}
              assetId={state.result.assetId}
              content={state.result.content}
              isFavorite={false}
              projectId={form.getValues("projectId") || null}
              projects={projects}
              afterDelete="/dashboard/3d-lab"
            />
          </div>
        )}
      </div>
    </div>
  );
}
