"use client";

import { useActionState, useState } from "react";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { languages } from "@/config/options";
import { saveBrand } from "@/lib/actions/workspace";
import { idleState } from "@/lib/actions/types";
import type { BrandRow } from "@/lib/supabase/database.types";

type BrandFormProps = { brand?: BrandRow };

export function BrandForm({ brand }: BrandFormProps) {
  const [state, action] = useActionState(saveBrand, idleState);
  const errors = state.fieldErrors ?? {};
  // Prefer echoed values (after an error) over the stored record.
  const v = (key: string, stored: string | null | undefined) => state.values?.[key] ?? stored ?? "";
  const [colors, setColors] = useState(v("brandColors", brand?.brand_colors.join(", ")));
  const swatches = colors.split(/[\s,]+/).filter((c) => /^#(?:[0-9a-f]{3}){1,2}$/i.test(c));

  const text = (name: string, label: string, stored: string | null | undefined, opts: { hint?: string; optional?: boolean; max?: number; rows?: number; placeholder?: string } = {}) => (
    <Field label={label} htmlFor={name} error={errors[name]} hint={opts.hint} optional={opts.optional}>
      {opts.rows ? (
        <Textarea {...describedBy(name, errors[name], opts.hint)} name={name} rows={opts.rows} maxLength={opts.max} defaultValue={v(name, stored)} placeholder={opts.placeholder} />
      ) : (
        <Input {...describedBy(name, errors[name], opts.hint)} name={name} maxLength={opts.max} defaultValue={v(name, stored)} placeholder={opts.placeholder} />
      )}
    </Field>
  );

  return (
    <form action={action} className="space-y-6" noValidate>
      {brand && <input type="hidden" name="id" value={brand.id} />}
      <FormMessage state={state} />

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">Identity</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Brand name", brand?.name, { max: 80, placeholder: "Northwind Cycles" })}
          {text("industry", "Industry", brand?.industry, { optional: true, max: 80, placeholder: "Urban mobility" })}
        </div>
        {text("description", "What the business does", brand?.description, { optional: true, rows: 3, max: 2000 })}
        {text("products", "Products and services", brand?.products, { optional: true, rows: 3, max: 2000 })}
        {text("websiteUrl", "Website", brand?.website_url, {
          optional: true,
          max: 300,
          placeholder: "https://",
          hint: "Stored for reference only — VYRA does not visit or crawl it.",
        })}
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">Voice & audience</h2>
        {text("targetAudience", "Target audience", brand?.target_audience, { optional: true, rows: 2, max: 1000 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("toneOfVoice", "Tone of voice", brand?.tone_of_voice, { optional: true, max: 200, placeholder: "Confident, warm, never salesy" })}
          <Field label="Preferred language" htmlFor="preferredLanguage">
            <Select id="preferredLanguage" name="preferredLanguage" defaultValue={v("preferredLanguage", brand?.preferred_language ?? "English")}>
              {languages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
        </div>
        {text("brandPersonality", "Brand personality", brand?.brand_personality, { optional: true, rows: 2, max: 500 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("preferredPhrases", "Phrases to use", brand?.preferred_phrases.join("\n"), {
            optional: true,
            rows: 4,
            hint: "One per line or comma-separated.",
          })}
          {text("forbiddenPhrases", "Phrases to never use", brand?.forbidden_phrases.join("\n"), {
            optional: true,
            rows: 4,
            hint: "VYRA instructs the AI to avoid these.",
          })}
        </div>
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">Visual identity</h2>
        <Field label="Brand colours" htmlFor="brandColors" optional error={errors.brandColors} hint="Hex values, e.g. #8B5CF6, #0EA5E9">
          <Input
            {...describedBy("brandColors", errors.brandColors, "Hex values")}
            name="brandColors"
            value={colors}
            onChange={(e) => setColors(e.target.value)}
            placeholder="#8B5CF6, #0EA5E9"
            maxLength={200}
          />
        </Field>
        {swatches.length > 0 && (
          <div className="flex gap-2" aria-label="Colour preview">
            {swatches.slice(0, 8).map((c, i) => (
              <span key={`${c}-${i}`} className="size-8 rounded-lg ring-1 ring-border-strong" style={{ background: c }} title={c} />
            ))}
          </div>
        )}
        {text("typography", "Typography", brand?.typography, { optional: true, max: 200, placeholder: "Geometric sans for headings, humanist for body" })}
      </Card>

      <div className="flex justify-end">
        <SubmitButton>{brand ? "Save changes" : "Create brand"}</SubmitButton>
      </div>
    </form>
  );
}
