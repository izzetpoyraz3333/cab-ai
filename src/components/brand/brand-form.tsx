"use client";

import { useActionState, useRef, useState } from "react";
import { BrandImport } from "./brand-import";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { languages } from "@/config/options";
import { useI18n } from "@/i18n/client";
import { saveBrand } from "@/lib/actions/workspace";
import { idleState } from "@/lib/actions/types";
import type { BrandSuggestion } from "@/lib/brand-import/parse";
import type { BrandRow } from "@/lib/db/types";

type BrandFormProps = { brand?: BrandRow };

export function BrandForm({ brand }: BrandFormProps) {
  const { t } = useI18n();
  const b = t.brands.form;
  const [state, action] = useActionState(saveBrand, idleState);
  const errors = state.fieldErrors ?? {};
  // Prefer echoed values (after an error) over the stored record.
  const v = (key: string, stored: string | null | undefined) => state.values?.[key] ?? stored ?? "";
  const [colors, setColors] = useState(v("brandColors", brand?.brand_colors.join(", ")));
  const formRef = useRef<HTMLFormElement>(null);

  /** Fill empty fields from a website suggestion; returns how many were filled. */
  function applySuggestion(s: BrandSuggestion) {
    const form = formRef.current;
    if (!form) return 0;
    let filled = 0;
    const fill = (name: string, value: string | undefined) => {
      const el = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (!el || !value || el.value.trim()) return;
      el.value = value;
      filled++;
    };
    fill("name", s.name);
    fill("description", s.description);
    fill("websiteUrl", s.websiteUrl);
    fill("typography", s.typography);
    if (!brand && s.language) {
      const select = form.elements.namedItem("preferredLanguage") as HTMLSelectElement | null;
      if (select && select.value !== s.language && [...select.options].some((o) => o.value === s.language)) {
        select.value = s.language;
        filled++;
      }
    }
    if (!colors.trim() && s.colors.length) {
      setColors(s.colors.join(", "));
      filled++;
    }
    return filled;
  }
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
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      {brand && <input type="hidden" name="id" value={brand.id} />}
      <FormMessage state={state} />
      <BrandImport onApply={applySuggestion} />

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">{b.identity}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", b.name, brand?.name, { max: 80, placeholder: b.namePlaceholder })}
          {text("industry", b.industry, brand?.industry, { optional: true, max: 80, placeholder: b.industryPlaceholder })}
        </div>
        {text("description", b.description, brand?.description, { optional: true, rows: 3, max: 2000 })}
        {text("products", b.products, brand?.products, { optional: true, rows: 3, max: 2000 })}
        {text("websiteUrl", b.website, brand?.website_url, { optional: true, max: 300, placeholder: "https://", hint: b.websiteHint })}
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">{b.voice}</h2>
        {text("targetAudience", b.audience, brand?.target_audience, { optional: true, rows: 2, max: 1000 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("toneOfVoice", b.tone, brand?.tone_of_voice, { optional: true, max: 200, placeholder: b.tonePlaceholder })}
          <Field label={b.language} htmlFor="preferredLanguage">
            <Select id="preferredLanguage" name="preferredLanguage" defaultValue={v("preferredLanguage", brand?.preferred_language ?? "English")}>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {t.options.languages[l]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {text("brandPersonality", b.personality, brand?.brand_personality, { optional: true, rows: 2, max: 500 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("preferredPhrases", b.preferred, brand?.preferred_phrases.join("\n"), { optional: true, rows: 4, hint: b.listHint })}
          {text("forbiddenPhrases", b.forbidden, brand?.forbidden_phrases.join("\n"), { optional: true, rows: 4, hint: b.forbiddenHint })}
        </div>
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">{b.visual}</h2>
        <Field label={b.colors} htmlFor="brandColors" optional error={errors.brandColors} hint={b.colorsHint}>
          <Input
            {...describedBy("brandColors", errors.brandColors, b.colorsHint)}
            name="brandColors"
            value={colors}
            onChange={(e) => setColors(e.target.value)}
            placeholder="#8B5CF6, #0EA5E9"
            maxLength={200}
          />
        </Field>
        {swatches.length > 0 && (
          <div className="flex gap-2" aria-label={b.colorPreview}>
            {swatches.slice(0, 8).map((c, i) => (
              <span key={`${c}-${i}`} className="size-8 rounded-lg ring-1 ring-border-strong" style={{ background: c }} title={c} />
            ))}
          </div>
        )}
        {text("typography", b.typography, brand?.typography, { optional: true, max: 200, placeholder: b.typographyPlaceholder })}
      </Card>

      <div className="flex justify-end">
        <SubmitButton>{brand ? b.save : b.create}</SubmitButton>
      </div>
    </form>
  );
}
