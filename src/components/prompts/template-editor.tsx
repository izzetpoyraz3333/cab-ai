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
import { extractVariables } from "@/lib/prompts/template";

type Editable = { id: string; title: string; description: string | null; category: string; template: string; language: string; tags: string[] };

export function TemplateEditor({ template }: { template?: Editable }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await savePromptTemplate(prev, fd);
    if (result.status === "success") {
      setOpen(false);
      toast.success("Template saved");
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
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${template.title}`}>
            <Pencil />
          </Button>
        ) : (
          <Button variant="secondary">
            <Plus /> New template
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{template ? "Edit template" : "New template"}</DialogTitle>
          <DialogDescription>
            Use {"{{variable_name}}"} placeholders (lowercase, underscores). Private templates are only visible to you.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="flex flex-col gap-4" noValidate>
          {template && <input type="hidden" name="id" value={template.id} />}
          <FormMessage state={state.status === "error" ? state : idleState} />
          <Field label="Title" htmlFor="t-title" error={errors.title}>
            <Input {...describedBy("t-title", errors.title)} name="title" maxLength={120} defaultValue={v.title ?? template?.title} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="t-category">
              <Select id="t-category" name="category" defaultValue={v.category ?? template?.category ?? "social"}>
                {promptCategories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Language" htmlFor="t-language">
              <Select id="t-language" name="language" defaultValue={v.language ?? template?.language ?? "English"}>
                {languages.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Description" htmlFor="t-description" optional error={errors.description}>
            <Input {...describedBy("t-description", errors.description)} name="description" maxLength={500} defaultValue={v.description ?? template?.description ?? ""} />
          </Field>
          <Field label="Template" htmlFor="t-template" error={errors.template}>
            <Textarea
              {...describedBy("t-template", errors.template)}
              name="template"
              rows={6}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a tweet announcing {{product}} for {{audience}}."
              className="font-mono text-[13px]"
            />
          </Field>
          <p className="-mt-2 text-xs text-subtle">
            {variables.length ? `Variables: ${variables.join(", ")}` : "No variables detected yet."}
          </p>
          <Field label="Tags" htmlFor="t-tags" optional hint="Comma-separated">
            <Input id="t-tags" name="tags" defaultValue={v.tags ?? template?.tags.join(", ")} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton>Save template</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TemplateDeleteButton({ id, title }: { id: string; title: string }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${title}`} className="text-subtle hover:text-danger">
          <Trash2 />
        </Button>
      }
      title="Delete this template?"
      description="This only removes your private template. It can't be undone."
      confirmLabel="Delete"
      destructive
      onConfirm={async () => {
        const result = await deletePromptTemplate(id);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success("Template deleted");
      }}
    />
  );
}
