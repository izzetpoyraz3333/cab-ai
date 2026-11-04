"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/form-controls";
import { languages } from "@/config/options";
import { useI18n } from "@/i18n/client";

/** Localise a saved campaign into another language; opens the new library item when done. */
export function LocalizeCampaignButton({ assetId }: { assetId: string }) {
  const { t, fmt } = useI18n();
  const l = t.localize;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<(typeof languages)[number]>("Turkish");
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      const res = await fetch("/api/generate/campaign-translate", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({ assetId, language }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; assetId?: string; error?: { code?: string } };
      if (!res.ok || !json.ok || !json.assetId) {
        const code = (json.error?.code ?? "internal") as keyof typeof t.errors;
        toast.error(t.errors[code] ?? t.errors.internal);
        return;
      }
      setOpen(false);
      toast.success(fmt(l.done, { language: t.options.languages[language] }));
      router.push(`/dashboard/library/${json.assetId}`);
    } catch {
      toast.error(t.errors.internal);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && setOpen(v)}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <Languages /> {l.button}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{l.title}</DialogTitle>
          <DialogDescription>{l.body}</DialogDescription>
        </DialogHeader>
        <Field label={l.language} htmlFor="localize-language">
          <Select id="localize-language" value={language} onChange={(e) => setLanguage(e.target.value as typeof language)} disabled={pending}>
            {languages.map((x) => (
              <option key={x} value={x}>
                {t.options.languages[x]}
              </option>
            ))}
          </Select>
        </Field>
        {pending && <p className="text-sm text-muted">{l.working}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            {t.common.cancel}
          </Button>
          <Button onClick={run} loading={pending}>
            <Languages /> {l.start}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
