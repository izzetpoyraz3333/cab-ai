"use client";

import { useActionState, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { languages, promptCategories } from "@/config/options";
import { deletePromptTemplate, savePromptTemplate } from "@/lib/actions/workspace";
import { idleState, type ActionState } from "@/lib/actions/types";
import { useI18n } from "@/i18n/client";
import { extractVariables } from "@/lib/prompts/template";

type Editable = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  template: string;
  language: string;
  tags: string[];
  visibility: "private" | "public" | "system";
};

export function TemplateEditor({ template }: { template?: Editable }) {
  const { t, fmt } = useI18n();
  const p = t.prompts;
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await savePromptTemplate(prev, fd);
    if (result.status === "success") {
      setOpen(false);
      toast.success(p.saved);
    }
    return result;
  }, idleState);
  const errors = state.fieldErrors ?? {};
  const v = state.values ?? {};
  const [body, setBody] = useState(template?.template ?? "");
  const variables = extractVariables(body);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {template ? (
          <Button variant="ghost" size="icon-sm" aria-label={fmt(p.editAria, { title: template.title })}>
            <Pencil />
          </Button>
        ) : (
          <Button variant="secondary">
            <Plus /> {p.newTemplate}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{template ? p.editTemplate : p.newTemplate}</DialogTitle>
          <DialogDescription>{p.editorBody}</DialogDescription>
        </DialogHeader>
        <form action={action} className="flex flex-col gap-4" noValidate>
          {template && <input type="hidden" name="id" value={template.id} />}
          <FormMessage state={state.status === "error" ? state : idleState} />
          <Field label={p.fieldTitle} htmlFor="t-title" error={errors.title}>
            <Input {...describedBy("t-title", errors.title)} name="title" maxLength={120} defaultValue={v.title ?? template?.title} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={p.category} htmlFor="t-category">
              <Select id="t-category" name="category" defaultValue={v.category ?? template?.category ?? "social"}>
                {promptCategories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {t.options.promptCategories[c.value]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.common.language} htmlFor="t-language">
              <Select id="t-language" name="language" defaultValue={v.language ?? template?.language ?? "English"}>
                {languages.map((l) => (
                  <option key={l} value={l}>
                    {t.options.languages[l]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={p.descriptionField} htmlFor="t-description" optional error={errors.description}>
            <Input {...describedBy("t-description", errors.description)} name="description" maxLength={500} defaultValue={v.description ?? template?.description ?? ""} />
          </Field>
          <Field label={p.template} htmlFor="t-template" error={errors.template}>
            <Textarea
              {...describedBy("t-template", errors.template)}
              name="template"
              rows={6}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={p.templatePlaceholder}
              className="font-mono text-[13px]"
            />
          </Field>
          <p className="-mt-2 text-xs text-subtle">
            {variables.length ? fmt(p.detected, { list: variables.join(", ") }) : p.noneDetected}
          </p>
          <Field label={p.visibility} htmlFor="t-visibility">
            <Select id="t-visibility" name="visibility" defaultValue={v.visibility ?? (template?.visibility === "public" ? "public" : "private")}>
              <option value="private">{p.visibilityPrivate}</option>
              <option value="public">{p.visibilityPublic}</option>
            </Select>
          </Field>
          <Field label={p.tags} htmlFor="t-tags" optional hint={p.tagsHint}>
            <Input id="t-tags" name="tags" defaultValue={v.tags ?? template?.tags.join(", ")} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <SubmitButton>{p.saveTemplate}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TemplateDeleteButton({ id, title }: { id: string; title: string }) {
  const { t, fmt } = useI18n();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={fmt(t.prompts.deleteAria, { title })} className="text-subtle hover:text-danger">
          <Trash2 />
        </Button>
      }
      title={t.prompts.deleteTitle}
      description={t.prompts.deleteBody}
      confirmLabel={t.common.delete}
      destructive
      onConfirm={async () => {
        const result = await deletePromptTemplate(id);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success(t.prompts.deleted);
      }}
    />
  );
}
