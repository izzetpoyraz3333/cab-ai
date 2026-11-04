"use client";

import { useState, useTransition } from "react";
import { CalendarPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { platforms } from "@/config/options";
import { useI18n } from "@/i18n/client";
import { deleteCalendarEntry, saveCalendarEntry } from "@/lib/actions/calendar";
import { cn } from "@/lib/utils";

export type EntryView = {
  id: string;
  scheduled_on: string;
  platform: string;
  title: string;
  notes: string | null;
  status: "planned" | "ready" | "published";
  asset_id: string | null;
};
type AssetOption = { id: string; title: string };

const STATUS_STYLE: Record<EntryView["status"], string> = {
  planned: "border-border-strong bg-surface-raised",
  ready: "border-warning/40 bg-warning-soft",
  published: "border-success/40 bg-success-soft",
};

/** Add (no `entry`) or edit a calendar entry. `trigger` renders the opener. */
export function EntryDialog({ entry, day, assets, trigger }: { entry?: EntryView; day: string; assets: AssetOption[]; trigger: React.ReactNode }) {
  const { t } = useI18n();
  const c = t.calendar;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    scheduledOn: entry?.scheduled_on ?? day,
    platform: entry?.platform ?? "instagram",
    title: entry?.title ?? "",
    notes: entry?.notes ?? "",
    status: entry?.status ?? ("planned" as EntryView["status"]),
    assetId: entry?.asset_id ?? "",
  });
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await saveCalendarEntry(entry?.id ?? null, form);
      if (!result.ok) return void toast.error(result.error);
      toast.success(c.saved);
      setOpen(false);
    });
  }

  function remove() {
    if (!entry) return;
    startTransition(async () => {
      const result = await deleteCalendarEntry(entry.id);
      if (!result.ok) return void toast.error(result.error);
      toast.success(c.deleted);
      setOpen(false);
    });
  }

  const idp = entry?.id ?? `new-${day}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{entry ? c.editEntry : c.newEntry}</DialogTitle>
          <DialogDescription>{c.dialogBody}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label={c.entryTitle} htmlFor={`${idp}-title`}>
            <Input id={`${idp}-title`} value={form.title} maxLength={160} required onChange={(e) => set("title", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={c.date} htmlFor={`${idp}-date`}>
              <Input id={`${idp}-date`} type="date" value={form.scheduledOn} required onChange={(e) => set("scheduledOn", e.target.value)} />
            </Field>
            <Field label={c.platform} htmlFor={`${idp}-platform`}>
              <Select id={`${idp}-platform`} value={form.platform} onChange={(e) => set("platform", e.target.value)}>
                {platforms.map((p) => (
                  <option key={p.value} value={p.value}>
                    {t.options.platforms[p.value]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c.status} htmlFor={`${idp}-status`}>
              <Select id={`${idp}-status`} value={form.status} onChange={(e) => set("status", e.target.value as EntryView["status"])}>
                {(["planned", "ready", "published"] as const).map((s) => (
                  <option key={s} value={s}>
                    {c.statuses[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={c.linkItem} htmlFor={`${idp}-asset`} optional>
            <Select id={`${idp}-asset`} value={form.assetId} onChange={(e) => set("assetId", e.target.value)}>
              <option value="">{t.common.none}</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={c.notes} htmlFor={`${idp}-notes`} optional>
            <Textarea id={`${idp}-notes`} rows={3} maxLength={1000} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
          <DialogFooter>
            {entry && (
              <Button type="button" variant="ghost" className="mr-auto text-danger hover:bg-danger-soft hover:text-danger" onClick={remove} disabled={pending}>
                <Trash2 /> {c.delete}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" loading={pending} disabled={!form.title.trim()}>
              {c.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EntryChip({ entry, assets }: { entry: EntryView; assets: AssetOption[] }) {
  const { t } = useI18n();
  return (
    <EntryDialog
      entry={entry}
      day={entry.scheduled_on}
      assets={assets}
      trigger={
        <button
          type="button"
          className={cn("w-full truncate rounded-md border px-1.5 py-1 text-left text-[11px] leading-tight hover:brightness-110", STATUS_STYLE[entry.status])}
          title={`${entry.title} · ${t.options.platforms[entry.platform as keyof typeof t.options.platforms] ?? entry.platform} · ${t.calendar.statuses[entry.status]}`}
        >
          {entry.title}
        </button>
      }
    />
  );
}

export function AddEntryButton({ day, assets, label }: { day: string; assets: AssetOption[]; label: string }) {
  return (
    <EntryDialog
      day={day}
      assets={assets}
      trigger={
        <button type="button" aria-label={label} className="grid size-6 place-items-center rounded-md text-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-hover hover:text-text focus-visible:opacity-100">
          <CalendarPlus className="size-3.5" />
        </button>
      }
    />
  );
}

export function NewEntryButton({ day, assets }: { day: string; assets: AssetOption[] }) {
  const { t } = useI18n();
  return (
    <EntryDialog
      day={day}
      assets={assets}
      trigger={
        <Button>
          <CalendarPlus /> {t.calendar.newEntry}
        </Button>
      }
    />
  );
}
