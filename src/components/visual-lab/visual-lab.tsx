"use client";

import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Coins, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { CancelledNotice, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import type { ProjectOption } from "@/components/dashboard/asset-toolbar";
import { aspectRatios, imageStyles, lightingOptions, platforms } from "@/config/options";
import { useGeneration } from "@/hooks/use-generation";
import {
  visualInputSchema,
  visualOutputSchema,
  type VisualFormValues,
  type VisualInput,
  type VisualOutput,
} from "@/lib/validation/visual";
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
            <Field label="Describe the image" htmlFor="description" error={err("description")}>
              <Textarea
                {...describedBy("description", err("description"))}
                {...register("description")}
                rows={4}
                placeholder="A ceramic coffee cup on a sunlit café table, steam rising, city street blurred behind"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Style" htmlFor="style">
                <Select id="style" {...register("style")}>
                  {imageStyles.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Aspect ratio" htmlFor="aspectRatio">
                <Select id="aspectRatio" {...register("aspectRatio")}>
                  {aspectRatios.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Lighting" htmlFor="lighting" optional>
                <Select id="lighting" {...register("lighting")}>
                  <option value="">Let VYRA decide</option>
                  {lightingOptions.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Platform" htmlFor="platform" optional>
                <Select id="platform" {...register("platform")}>
                  <option value="">Any</option>
                  {platforms.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Composition" htmlFor="composition" optional error={err("composition")}>
              <Input id="composition" {...register("composition")} placeholder="Rule of thirds, subject left, space for text right" />
            </Field>
            <Field label="Mood" htmlFor="mood" optional error={err("mood")}>
              <Input id="mood" {...register("mood")} placeholder="Calm, optimistic, early morning" />
            </Field>
            <Field label="Avoid" htmlFor="negative" optional hint="Things that must not appear" error={err("negative")}>
              <Input {...describedBy("negative", err("negative"), "Things that must not appear")} {...register("negative")} placeholder="Text, logos, people" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand" htmlFor="v-brand" optional>
                <Select id="v-brand" {...register("brandId")}>
                  <option value="">None</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Project" htmlFor="v-project" optional>
                <Select id="v-project" {...register("projectId")}>
                  <option value="">None</option>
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
              <Wand2 /> Build image prompt
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-subtle">
              <Coins className="size-3.5" aria-hidden />
              {cost !== null ? `${cost} credits` : "Cost unavailable"}
              {remaining !== null && ` · ${remaining} left`}
            </p>
            {!configured && <p className="text-center text-xs text-warning">AI generation isn&apos;t configured on this server yet.</p>}
          </div>
        </form>
      </Card>
      <div ref={resultRef} className="min-w-0 scroll-mt-6">
        {state.status === "idle" && (
          <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-border-strong p-8 text-center">
            <Wand2 className="size-6 text-accent-text" aria-hidden />
            <h2 className="mt-4 font-semibold">Art-direct before you render</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted">
              VYRA turns your idea into a detailed, structured prompt — plus a short version, a negative prompt and
              alternative directions — for use in any image generator.
            </p>
          </div>
        )}
        {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label="Composing your prompt" />}
        {state.status === "cancelled" && <CancelledNotice />}
        {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
        {state.status === "success" && (
          <div className="animate-fade-in">
            <p className="mb-4 text-xs text-subtle" role="status">
              Saved to your library · {state.result.units} credits used
            </p>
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
