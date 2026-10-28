"use client";

import { useActionState, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { projectTypes } from "@/config/options";
import { useI18n } from "@/i18n/client";
import { saveProject } from "@/lib/actions/workspace";
import { idleState, type ActionState } from "@/lib/actions/types";

type ProjectDialogProps = {
  brands: { id: string; name: string }[];
  project?: { id: string; title: string; description: string | null; project_type: string; brand_id: string | null };
  /** Open automatically when the URL has ?new=1 (used by quick actions). */
  openFromQuery?: boolean;
};

export function ProjectDialog({ brands, project, openFromQuery = false }: ProjectDialogProps) {
  const { t } = useI18n();
  const p = t.projects;
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(openFromQuery && params.get("new") === "1");
  // Close after a successful edit (a create redirects to the new project instead).
  const [state, action] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await saveProject(prev, formData);
    if (result.status === "success") setOpen(false);
    return result;
  }, idleState);
  const errors = state.fieldErrors ?? {};
  const v = state.values ?? {};

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next && params.get("new")) router.replace(pathname, { scroll: false });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {project ? (
          <Button variant="secondary" size="sm">
            <Pencil /> {t.common.edit}
          </Button>
        ) : (
          <Button>
            <Plus /> {p.newProject}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? p.editProject : p.newProject}</DialogTitle>
          <DialogDescription>{p.dialogBody}</DialogDescription>
        </DialogHeader>
        <form action={action} className="flex flex-col gap-4" noValidate>
          {project && <input type="hidden" name="id" value={project.id} />}
          <FormMessage state={state.status === "error" ? state : idleState} />
          <Field label={p.fieldTitle} htmlFor="project-title" error={errors.title}>
            <Input
              {...describedBy("project-title", errors.title)}
              name="title"
              maxLength={120}
              required
              autoFocus
              defaultValue={v.title ?? project?.title}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={p.type} htmlFor="project-type">
              <Select id="project-type" name="projectType" defaultValue={v.projectType ?? project?.project_type ?? "campaign"}>
                {projectTypes.map((x) => (
                  <option key={x.value} value={x.value}>
                    {t.options.projectTypes[x.value]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={p.brand} htmlFor="project-brand" optional>
              <Select id="project-brand" name="brandId" defaultValue={v.brandId ?? project?.brand_id ?? ""}>
                <option value="">{t.common.none}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={p.descriptionField} htmlFor="project-description" optional error={errors.description}>
            <Textarea
              {...describedBy("project-description", errors.description)}
              name="description"
              rows={3}
              maxLength={2000}
              defaultValue={v.description ?? project?.description ?? ""}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <SubmitButton>{project ? t.common.save : p.create}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
