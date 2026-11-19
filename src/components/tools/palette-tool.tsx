"use client";

import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { bestTextOn, contrastRatio, harmonies, HEX_RE, normalizeHex, wcagLevel } from "@/lib/color";
import { cn } from "@/lib/utils";

/*
 * Palette and contrast tool: harmonies around a base colour (or a brand's colours) and a WCAG
 * contrast matrix for every text/background pair. Everything runs in the browser.
 */

type Brand = { id: string; name: string; brand_colors?: string[] };

function Swatch({ hex, label }: { hex: string; label?: string }) {
  return (
    <li className="overflow-hidden rounded-xl border border-border">
      <div className="grid h-16 place-items-center text-xs font-medium" style={{ background: hex, color: bestTextOn(hex) }}>
        {label}
      </div>
      <div className="flex items-center justify-between gap-1 bg-surface px-2 py-1.5">
        <span className="font-mono text-xs">{hex}</span>
        <CopyButton value={hex} />
      </div>
    </li>
  );
}

export function PaletteTool({ brands }: { brands: Brand[] }) {
  const { t, fmt } = useI18n();
  const p = t.paletteTool;
  const firstBrand = brands.find((b) => (b.brand_colors ?? []).some((c) => HEX_RE.test(c)));
  const [brandId, setBrandId] = useState(firstBrand?.id ?? "");
  const [custom, setCustom] = useState("#7c3aed, #0ea5e9");
  const source = brandId ? (brands.find((b) => b.id === brandId)?.brand_colors ?? []).join(", ") : custom;
  const colors = useMemo(
    () => [...new Set(source.split(/[\s,]+/).filter((c) => HEX_RE.test(c.startsWith("#") ? c : `#${c}`)).map((c) => normalizeHex(c)))].slice(0, 6),
    [source],
  );
  const [base, setBase] = useState(0);
  const baseHex = colors[Math.min(base, colors.length - 1)];
  const sets = baseHex ? harmonies(baseHex) : null;
  const matrix = [...colors, "#ffffff", "#0b0b14"];

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={p.source} htmlFor="pal-brand">
          <Select id="pal-brand" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
            <option value="">{p.customColors}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        {!brandId && (
          <Field label={p.colorsLabel} htmlFor="pal-custom" hint={p.colorsHint}>
            <Input id="pal-custom" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={120} />
          </Field>
        )}
      </div>

      {colors.length === 0 ? (
        <p className="rounded-xl bg-bg-subtle p-4 text-sm text-muted">{p.noColors}</p>
      ) : (
        <>
          <section aria-labelledby="pal-base">
            <h2 id="pal-base" className="mb-3 text-sm font-semibold">
              {p.baseTitle}
            </h2>
            <div role="radiogroup" aria-label={p.baseTitle} className="flex flex-wrap gap-2">
              {colors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={i === base}
                  onClick={() => setBase(i)}
                  className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs", i === base ? "border-accent bg-accent-soft" : "border-border")}
                >
                  <span className="size-4 rounded-full ring-1 ring-border-strong" style={{ background: c }} aria-hidden />
                  {c}
                </button>
              ))}
            </div>
          </section>

          {sets && (
            <section aria-labelledby="pal-harmonies" className="space-y-5">
              <h2 id="pal-harmonies" className="text-sm font-semibold">
                {p.harmoniesTitle}
              </h2>
              {(["complementary", "analogous", "triadic", "splitComplementary", "tints", "shades"] as const).map((key) => (
                <div key={key}>
                  <h3 className="mb-2 text-xs font-medium tracking-wide text-subtle uppercase">{p.sets[key]}</h3>
                  <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                    {sets[key].map((hex, i) => (
                      <Swatch key={`${key}-${i}`} hex={hex} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          <section aria-labelledby="pal-contrast">
            <h2 id="pal-contrast" className="text-sm font-semibold">
              {p.contrastTitle}
            </h2>
            <p className="mt-1 mb-3 text-xs text-subtle">{p.contrastHint}</p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[520px] border-collapse text-xs">
                <caption className="sr-only">{p.contrastTitle}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="bg-bg-subtle p-2 text-left font-medium text-subtle">
                      {p.textOnBg}
                    </th>
                    {matrix.map((bg) => (
                      <th key={bg} scope="col" className="p-2 font-mono font-medium" style={{ background: bg, color: bestTextOn(bg) }}>
                        {bg}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.map((fg) => (
                    <tr key={fg}>
                      <th scope="row" className="bg-bg-subtle p-2 text-left font-mono font-medium">
                        <span className="mr-1.5 inline-block size-3 rounded-full align-middle ring-1 ring-border-strong" style={{ background: fg }} aria-hidden />
                        {fg}
                      </th>
                      {matrix.map((bg) => {
                        if (fg === bg) return <td key={bg} className="p-2 text-center text-subtle">—</td>;
                        const ratio = contrastRatio(fg, bg);
                        const level = wcagLevel(ratio);
                        return (
                          <td key={bg} className="p-1.5">
                            {/* A live sample: failing pairs are shown as they really look (that is the point), so
                                it is exposed as an image with the ratio as its text alternative. */}
                            <div
                              role="img"
                              aria-label={`${fg} / ${bg}: ${ratio.toFixed(1)}:1`}
                              data-contrast-sample
                              className="rounded-md px-2 py-1.5 text-center"
                              style={{ background: bg, color: fg }}
                            >
                              <span className="font-semibold" aria-hidden>
                                Aa
                              </span>{" "}
                              <span className="font-mono" aria-hidden>
                                {ratio.toFixed(1)}
                              </span>
                            </div>
                            <p className={cn("mt-1 flex items-center justify-center gap-1 text-[11px]", level === "fail" ? "text-danger" : "text-success")}>
                              {level === "fail" ? <X className="size-3" aria-hidden /> : <Check className="size-3" aria-hidden />}
                              {p.levels[level]}
                            </p>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-subtle">{fmt(p.legend, { aa: "4.5", large: "3", aaa: "7" })}</p>
          </section>
        </>
      )}
    </div>
  );
}
