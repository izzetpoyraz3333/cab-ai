"use client";

import { useState, useTransition } from "react";
import { Globe, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { importBrandFromUrl } from "@/lib/actions/brand-import";
import type { BrandSuggestion } from "@/lib/brand-import/parse";

/**
 * "Fill from website": reads the brand's public site on the server and pre-fills empty form
 * fields. Existing values are never overwritten; nothing is saved until the form is submitted.
 */
export function BrandImport({ onApply }: { onApply: (s: BrandSuggestion) => number }) {
  const { t, fmt } = useI18n();
  const b = t.brandImport;
  const [url, setUrl] = useState("");
  const [pending, startTransition] = useTransition();
  const [found, setFound] = useState<BrandSuggestion | null>(null);

  function run() {
    startTransition(async () => {
      const r = await importBrandFromUrl(url);
      if (!r.ok) return void toast.error(r.error);
      setFound(r.data);
      const filled = onApply(r.data);
      toast.success(filled > 0 ? fmt(b.filled, { n: filled }) : b.nothingNew);
    });
  }

  return (
    <Card className="relative overflow-hidden border-accent/30 p-5 sm:p-6">
      <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-accent/15 blur-3xl" />
      <div className="relative">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <Wand2 className="size-4 text-accent-text" aria-hidden /> {b.title}
        </h2>
        <p className="mt-1 text-sm text-muted">{b.body}</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input
              aria-label={b.url}
              className="pl-9"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="example.com"
              maxLength={300}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (url.trim()) run();
                }
              }}
            />
          </div>
          <Button type="button" onClick={run} loading={pending} disabled={!url.trim()}>
            {b.button}
          </Button>
        </div>
        {found && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted" data-testid="brand-import-result">
            {found.name && <span className="rounded-md bg-bg-subtle px-2 py-1">{found.name}</span>}
            {found.colors.map((c) => (
              <span key={c} className="flex items-center gap-1.5 rounded-md bg-bg-subtle px-2 py-1 font-mono">
                <span className="size-3 rounded-full ring-1 ring-border-strong" style={{ background: c }} aria-hidden />
                {c}
              </span>
            ))}
            {found.typography && <span className="rounded-md bg-bg-subtle px-2 py-1">{found.typography}</span>}
          </div>
        )}
        <p className="mt-3 text-xs text-subtle">{b.privacy}</p>
      </div>
    </Card>
  );
}
