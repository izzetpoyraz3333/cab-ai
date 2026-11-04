"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { createChallenge, deleteChallenge } from "@/lib/actions/admin";

const KINDS = ["any", "campaign", "visual_prompt", "scene_3d"] as const;

export function ChallengeForm({ today }: { today: string }) {
  const { t } = useI18n();
  const a = t.admin.challenges;
  const [pending, startTransition] = useTransition();
  const [key, setKey] = useState(0);

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-[15px] font-semibold">{a.newTitle}</h2>
      <form
        key={key}
        className="mt-4 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const get = (k: string) => String(f.get(k) ?? "");
          startTransition(async () => {
            const r = await createChallenge({
              titleEn: get("titleEn"),
              titleTr: get("titleTr"),
              bodyEn: get("bodyEn"),
              bodyTr: get("bodyTr"),
              kind: get("kind") as (typeof KINDS)[number],
              startsOn: get("startsOn"),
              days: get("days"),
            });
            if (!r.ok) return void toast.error(r.error);
            toast.success(a.created);
            setKey((k) => k + 1);
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.titleEn} htmlFor="titleEn">
            <Input id="titleEn" name="titleEn" required minLength={3} maxLength={100} />
          </Field>
          <Field label={a.titleTr} htmlFor="titleTr">
            <Input id="titleTr" name="titleTr" required minLength={3} maxLength={100} />
          </Field>
          <Field label={a.bodyEn} htmlFor="bodyEn">
            <Textarea id="bodyEn" name="bodyEn" rows={3} required minLength={10} maxLength={600} />
          </Field>
          <Field label={a.bodyTr} htmlFor="bodyTr">
            <Textarea id="bodyTr" name="bodyTr" rows={3} required minLength={10} maxLength={600} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={a.kind} htmlFor="kind">
            <Select id="kind" name="kind" defaultValue="any">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t.challenges.kinds[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={a.startsOn} htmlFor="startsOn">
            <Input id="startsOn" name="startsOn" type="date" required defaultValue={today} />
          </Field>
          <Field label={a.days} htmlFor="days">
            <Input id="days" name="days" type="number" required min={1} max={60} defaultValue={7} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={pending}>
            <Plus /> {a.create}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function DeleteChallengeButton({ id, title }: { id: string; title: string }) {
  const { t, fmt } = useI18n();
  const a = t.admin.challenges;
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger" aria-label={fmt(a.deleteNamed, { title })}>
          <Trash2 />
        </Button>
      }
      title={a.deleteTitle}
      description={a.deleteBody}
      confirmLabel={t.common.delete}
      destructive
      onConfirm={async () => {
        const r = await deleteChallenge(id);
        if (!r.ok) {
          toast.error(r.error);
          return false;
        }
        toast.success(a.deleted);
      }}
    />
  );
}
