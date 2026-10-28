"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Coins, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { CancelledNotice, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import type { ProjectOption } from "@/components/dashboard/asset-toolbar";
import { campaignObjectives, languages, platforms, tones } from "@/config/options";
import { useGeneration } from "@/hooks/use-generation";
import {
  campaignInputSchema,
  campaignOutputSchema,
  type CampaignFormValues,
  type CampaignInput,
  type CampaignOutput,
} from "@/lib/validation/campaign";
import { CampaignResult } from "./campaign-result";

type CampaignStudioProps = {
  brands: { id: string; name: string }[];
  projects: ProjectOption[];
  cost: number | null;
  remaining: number | null;
  configured: boolean;
  initial?: Partial<CampaignFormValues>;
  /** When set, generations are added to this existing campaign. */
  campaignId?: string;
};

const parseCampaign = (content: unknown): CampaignOutput | null => {
  const parsed = campaignOutputSchema.safeParse(content);
  return parsed.success ? parsed.data : null;
};

const DEFAULTS: CampaignFormValues = {
  name: "",
  objective: "awareness",
  platform: "instagram",
  audience: "",
  product: "",
  message: "",
  language: "English",
  tone: "Professional",
  variations: 3,
  brandId: "",
  projectId: "",
  industry: "",
  keywords: "",
  callToAction: "",
  constraints: "",
};

export function CampaignStudio({ brands, projects, cost, remaining, configured, initial, campaignId: initialCampaignId }: CampaignStudioProps) {
  const [showAdvanced, setShowAdvanced] = useState(Boolean(initial?.keywords || initial?.constraints || initial?.callToAction));
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const resultRef = useRef<HTMLDivElement>(null);
  const { state, generate, retry, cancel } = useGeneration<CampaignInput & { campaignId?: string }, CampaignOutput>(
    "/api/generate/campaign",
    parseCampaign,
  );

  const form = useForm<CampaignFormValues, unknown, CampaignInput>({
    resolver: zodResolver(campaignInputSchema),
    defaultValues: { ...DEFAULTS, brandId: brands.length === 1 ? brands[0].id : "", ...initial },
  });
  const { register, handleSubmit, formState } = form;
  const errors = formState.errors;
  const pending = state.status === "pending";

  async function submit(values: CampaignInput) {
    const result = await generate({ ...values, campaignId });
    if (result.status === "error" && result.error.fieldErrors) {
      // Server-side validation errors map back onto the form fields.
      for (const [name, message] of Object.entries(result.error.fieldErrors)) {
        if (name in DEFAULTS) form.setError(name as keyof CampaignFormValues, { message });
      }
    }
    if (result.status === "success") {
      // Later regenerations add versions to the same campaign.
      if (result.result.campaignId) setCampaignId(result.result.campaignId);
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => void handleSubmit(submit)(event);
  const insufficient = cost !== null && remaining !== null && remaining < cost;
  const err = (name: keyof CampaignFormValues) => errors[name]?.message;

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <Card className="h-fit p-5 xl:sticky xl:top-6">
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-busy={pending}>
          <fieldset disabled={pending} className="contents">
            <Field label="Campaign name" htmlFor="name" error={err("name")}>
              <Input {...describedBy("name", err("name"))} {...register("name")} placeholder="Spring e-bike launch" maxLength={120} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Objective" htmlFor="objective" error={err("objective")}>
                <Select {...describedBy("objective", err("objective"))} {...register("objective")}>
                  {campaignObjectives.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Platform" htmlFor="platform" error={err("platform")}>
                <Select {...describedBy("platform", err("platform"))} {...register("platform")}>
                  {platforms.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Brand" htmlFor="brandId" hint={brands.length === 0 ? "No brand yet — results use the tone below." : undefined}>
              <Select id="brandId" {...register("brandId")}>
                <option value="">No brand profile</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Product or service" htmlFor="product" error={err("product")}>
              <Textarea
                {...describedBy("product", err("product"))}
                {...register("product")}
                rows={2}
                placeholder="A foldable e-bike with 80 km range for city commuters"
              />
            </Field>
            <Field label="Target audience" htmlFor="audience" error={err("audience")}>
              <Textarea
                {...describedBy("audience", err("audience"))}
                {...register("audience")}
                rows={2}
                placeholder="Urban professionals aged 25–40 who commute 5–15 km"
              />
            </Field>
            <Field label="Main message" htmlFor="message" error={err("message")}>
              <Textarea
                {...describedBy("message", err("message"))}
                {...register("message")}
                rows={2}
                placeholder="Skip traffic and arrive fresh — no sweat, no parking."
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Tone" htmlFor="tone">
                <Select id="tone" {...register("tone")}>
                  {tones.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Language" htmlFor="language">
                <Select id="language" {...register("language")}>
                  {languages.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Variations" htmlFor="variations">
                <Select id="variations" {...register("variations")}>
                  {[2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex items-center gap-1.5 self-start text-[13px] text-muted hover:text-text"
              aria-expanded={showAdvanced}
              aria-controls="advanced-fields"
            >
              <ChevronDown className={`size-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`} aria-hidden />
              More options
            </button>
            {showAdvanced && (
              <div id="advanced-fields" className="flex flex-col gap-4">
                <Field label="Industry" htmlFor="industry" optional error={err("industry")}>
                  <Input id="industry" {...register("industry")} placeholder="Urban mobility" />
                </Field>
                <Field label="Keywords" htmlFor="keywords" optional hint="Comma-separated" error={err("keywords")}>
                  <Input {...describedBy("keywords", err("keywords"), "Comma-separated")} {...register("keywords")} placeholder="e-bike, commute, eco" />
                </Field>
                <Field label="Call to action" htmlFor="callToAction" optional error={err("callToAction")}>
                  <Input id="callToAction" {...register("callToAction")} placeholder="Book a free test ride" />
                </Field>
                <Field label="Constraints" htmlFor="constraints" optional error={err("constraints")}>
                  <Textarea id="constraints" {...register("constraints")} rows={2} placeholder="No price mentions. Avoid the word 'cheap'." />
                </Field>
                <Field label="Project" htmlFor="projectId" optional>
                  <Select id="projectId" {...register("projectId")}>
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
          </fieldset>

          <div className="mt-1 flex flex-col gap-2 border-t border-border pt-4">
            <Button type="submit" size="lg" loading={pending} disabled={!configured || insufficient}>
              <Sparkles /> {state.status === "success" ? "Regenerate" : "Generate campaign"}
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-subtle">
              <Coins className="size-3.5" aria-hidden />
              {cost !== null ? `${cost} credits` : "Credit cost unavailable"}
              {remaining !== null && ` · ${remaining} left this month`}
              {" · charged only on success"}
            </p>
            {!configured && (
              <p className="text-center text-xs text-warning">AI generation isn&apos;t configured on this server yet.</p>
            )}
            {insufficient && (
              <p className="text-center text-xs text-warning">
                Not enough credits this month. <Link href="/dashboard/usage" className="underline">View usage</Link>
              </p>
            )}
          </div>
        </form>
      </Card>

      <div ref={resultRef} className="min-w-0 scroll-mt-6">
        {state.status === "idle" && <ResultPlaceholder />}
        {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label="Generating your campaign" />}
        {state.status === "cancelled" && <CancelledNotice />}
        {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
        {state.status === "success" && (
          <div className="animate-fade-in">
            <p className="mb-4 text-xs text-subtle" role="status">
              {state.result.replayed
                ? "This request was already completed — showing the saved result (no extra credits used)."
                : `Saved to your library · ${state.result.units} credits used`}
            </p>
            <CampaignResult
              key={state.result.assetId}
              assetId={state.result.assetId}
              title={form.getValues("name")}
              content={state.result.content}
              isFavorite={false}
              projectId={form.getValues("projectId") || null}
              projects={projects}
              afterDelete="/dashboard/create"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function ResultPlaceholder() {
  return (
    <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-border-strong p-8 text-center">
      <div className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent-text">
        <Wand2 className="size-5" aria-hidden />
      </div>
      <h2 className="mt-4 font-semibold">Your campaign will appear here</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        Fill in the brief and generate. You&apos;ll get a concept, headlines, primary text, CTAs, platform adaptations
        and creative direction — all editable and saved automatically.
      </p>
    </div>
  );
}
