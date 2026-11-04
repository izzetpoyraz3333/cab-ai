"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Coins, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { appendDictation, DictateButton } from "@/components/forms/dictate-button";
import { CancelledNotice, CostLine, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import type { ProjectOption } from "@/components/dashboard/asset-toolbar";
import { briefPresets, type BriefPresetId } from "@/config/brief-presets";
import { campaignObjectives, languages, platforms, tones } from "@/config/options";
import { useGeneration } from "@/hooks/use-generation";
import { useI18n } from "@/i18n/client";
import { campaignInputSchema, campaignOutputSchema, type CampaignFormValues, type CampaignInput, type CampaignOutput } from "@/lib/validation/campaign";
import { CampaignResult } from "./campaign-result";

type CampaignStudioProps = {
  brands: { id: string; name: string; brand_colors?: string[] }[];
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
  const { t, locale } = useI18n();
  const s = t.studio;
  const o = t.options;
  const [showAdvanced, setShowAdvanced] = useState(Boolean(initial?.keywords || initial?.constraints || initial?.callToAction));
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const resultRef = useRef<HTMLDivElement>(null);
  const { state, generate, retry, cancel } = useGeneration<CampaignInput & { campaignId?: string }, CampaignOutput>("/api/generate/campaign", parseCampaign);

  const form = useForm<CampaignFormValues, unknown, CampaignInput>({
    resolver: zodResolver(campaignInputSchema),
    // Output language follows the interface language unless a brief says otherwise.
    defaultValues: { ...DEFAULTS, language: locale === "tr" ? "Turkish" : "English", brandId: brands.length === 1 ? brands[0].id : "", ...initial },
  });
  const { register, handleSubmit, formState } = form;
  function applyPreset(id: BriefPresetId) {
    const preset = briefPresets.find((p) => p.id === id);
    if (!preset) return;
    const text = t.presets.items[id];
    for (const [field, value] of [
      ["name", text.name],
      ["product", text.product],
      ["audience", text.audience],
      ["message", text.message],
      ["objective", preset.objective],
      ["platform", preset.platform],
      ["tone", preset.tone],
    ] as const)
      form.setValue(field, value, { shouldDirty: true, shouldValidate: formState.isSubmitted });
  }
  const dictate = (field: "product" | "audience" | "message", text: string) =>
    form.setValue(field, appendDictation(form.getValues(field) ?? "", text), { shouldDirty: true });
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
            <div role="group" aria-label={t.presets.title}>
              <p className="mb-2 text-xs font-medium tracking-wide text-subtle uppercase">{t.presets.title}</p>
              <div className="flex flex-wrap gap-1.5">
                {briefPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="rounded-full border border-border bg-bg-subtle px-3 py-1 text-xs text-muted transition-colors hover:border-accent/50 hover:text-text"
                  >
                    {t.presets.items[p.id].label}
                  </button>
                ))}
              </div>
            </div>
            <Field label={s.name} htmlFor="name" error={err("name")}>
              <Input {...describedBy("name", err("name"))} {...register("name")} placeholder={s.namePlaceholder} maxLength={120} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={s.objective} htmlFor="objective" error={err("objective")}>
                <Select {...describedBy("objective", err("objective"))} {...register("objective")}>
                  {campaignObjectives.map((x) => (
                    <option key={x.value} value={x.value}>
                      {o.objectives[x.value]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={s.platform} htmlFor="platform" error={err("platform")}>
                <Select {...describedBy("platform", err("platform"))} {...register("platform")}>
                  {platforms.map((x) => (
                    <option key={x.value} value={x.value}>
                      {o.platforms[x.value]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={s.brand} htmlFor="brandId" hint={brands.length === 0 ? s.noBrandHint : undefined}>
              <Select id="brandId" {...register("brandId")}>
                <option value="">{s.noBrand}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={s.product} htmlFor="product" error={err("product")}>
              <div className="relative">
                <Textarea {...describedBy("product", err("product"))} {...register("product")} rows={2} placeholder={s.productPlaceholder} className="pr-10" />
                <DictateButton className="absolute right-2 bottom-2" onText={(text) => dictate("product", text)} />
              </div>
            </Field>
            <Field label={s.audience} htmlFor="audience" error={err("audience")}>
              <div className="relative">
                <Textarea {...describedBy("audience", err("audience"))} {...register("audience")} rows={2} placeholder={s.audiencePlaceholder} className="pr-10" />
                <DictateButton className="absolute right-2 bottom-2" onText={(text) => dictate("audience", text)} />
              </div>
            </Field>
            <Field label={s.message} htmlFor="message" error={err("message")}>
              <div className="relative">
                <Textarea {...describedBy("message", err("message"))} {...register("message")} rows={2} placeholder={s.messagePlaceholder} className="pr-10" />
                <DictateButton className="absolute right-2 bottom-2" onText={(text) => dictate("message", text)} />
              </div>
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={s.tone} htmlFor="tone">
                <Select id="tone" {...register("tone")}>
                  {tones.map((x) => (
                    <option key={x} value={x}>
                      {o.tones[x]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={s.language} htmlFor="language">
                <Select id="language" {...register("language")}>
                  {languages.map((x) => (
                    <option key={x} value={x}>
                      {o.languages[x]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={s.variations} htmlFor="variations">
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
              {s.moreOptions}
            </button>
            {showAdvanced && (
              <div id="advanced-fields" className="flex flex-col gap-4">
                <Field label={s.industry} htmlFor="industry" optional error={err("industry")}>
                  <Input id="industry" {...register("industry")} placeholder={s.industryPlaceholder} />
                </Field>
                <Field label={s.keywords} htmlFor="keywords" optional hint={s.keywordsHint} error={err("keywords")}>
                  <Input {...describedBy("keywords", err("keywords"), s.keywordsHint)} {...register("keywords")} placeholder={s.keywordsPlaceholder} />
                </Field>
                <Field label={s.cta} htmlFor="callToAction" optional error={err("callToAction")}>
                  <Input id="callToAction" {...register("callToAction")} placeholder={s.ctaPlaceholder} />
                </Field>
                <Field label={s.constraints} htmlFor="constraints" optional error={err("constraints")}>
                  <Textarea id="constraints" {...register("constraints")} rows={2} placeholder={s.constraintsPlaceholder} />
                </Field>
                <Field label={s.project} htmlFor="projectId" optional>
                  <Select id="projectId" {...register("projectId")}>
                    <option value="">{t.common.none}</option>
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
              <Sparkles /> {state.status === "success" ? s.regenerate : s.generate}
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-subtle">
              <Coins className="size-3.5 shrink-0" aria-hidden />
              <CostLine cost={cost} remaining={remaining} />
            </p>
            {!configured && <p className="text-center text-xs text-warning">{t.generation.notConfigured}</p>}
            {insufficient && (
              <p className="text-center text-xs text-warning">
                {t.generation.insufficient}{" "}
                <Link href="/dashboard/usage" className="underline">
                  {t.generation.viewUsage}
                </Link>
              </p>
            )}
          </div>
        </form>
      </Card>

      <div ref={resultRef} className="min-w-0 scroll-mt-6">
        {state.status === "idle" && (
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-border-strong p-8 text-center">
            <div className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent-text">
              <Wand2 className="size-5" aria-hidden />
            </div>
            <h2 className="mt-4 font-semibold">{s.placeholderTitle}</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted">{s.placeholderBody}</p>
          </div>
        )}
        {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label={s.generating} />}
        {state.status === "cancelled" && <CancelledNotice />}
        {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
        {state.status === "success" && (
          <div className="animate-fade-in">
            <SuccessNote replayed={state.result.replayed} units={state.result.units} />
            <CampaignResult
              key={state.result.assetId}
              assetId={state.result.assetId}
              title={form.getValues("name")}
              content={state.result.content}
              isFavorite={false}
              projectId={form.getValues("projectId") || null}
              projects={projects}
              afterDelete="/dashboard/create"
              brand={previewBrand(brands, form.getValues("brandId"))}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function previewBrand(brands: CampaignStudioProps["brands"], id: string | undefined) {
  const b = id ? brands.find((x) => x.id === id) : undefined;
  return b ? { name: b.name, colors: b.brand_colors ?? [] } : null;
}

export function SuccessNote({ replayed, units }: { replayed: boolean; units: number }) {
  const { t, fmt } = useI18n();
  return (
    <p className="mb-4 text-xs text-subtle" role="status">
      {replayed ? t.generation.replayed : fmt(t.generation.savedToLibrary, { n: units })}
    </p>
  );
}
