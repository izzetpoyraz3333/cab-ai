"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bot, Play, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { fillTemplate, humanizeVariable, MAX_VARIABLE_LENGTH } from "@/lib/prompts/template";

type TemplateRunnerProps = {
  template: { id: string; title: string; description: string | null; template: string; variables: string[]; category: string };
};

/** Fill a template's variables and preview the exact prompt before using it anywhere. */
export function TemplateRunner({ template }: TemplateRunnerProps) {
  const { t, fmt } = useI18n();
  const p = t.prompts;
  const [values, setValues] = useState<Record<string, string>>({});
  const { text, missing } = useMemo(() => fillTemplate(template.template, values), [template.template, values]);
  const complete = missing.length === 0;
  const query = encodeURIComponent(text.slice(0, 1000));

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm">
          <Play /> {p.use}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{template.title}</DialogTitle>
          {template.description && <DialogDescription>{template.description}</DialogDescription>}
        </DialogHeader>
        {template.variables.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {template.variables.map((name) => (
              <Field key={name} label={humanizeVariable(name)} htmlFor={`var-${template.id}-${name}`}>
                <Input
                  id={`var-${template.id}-${name}`}
                  value={values[name] ?? ""}
                  maxLength={MAX_VARIABLE_LENGTH}
                  onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
                />
              </Field>
            ))}
          </div>
        )}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[13px] font-medium">{p.preview}</p>
            {!complete && <p className="text-xs text-warning">{fmt(p.stillEmpty, { n: missing.length })}</p>}
          </div>
          <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-bg-subtle p-4 text-sm leading-relaxed whitespace-pre-wrap" aria-live="polite">
            {text}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <CopyButton value={text} label={p.copyPrompt} size="sm" variant="secondary" />
          {template.category === "image" ? (
            <Button asChild size="sm" aria-disabled={!complete}>
              <Link href={complete ? `/dashboard/visual-lab?description=${query}` : "#"} onClick={(e) => !complete && e.preventDefault()}>
                <Wand2 /> {p.openVisual}
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm" aria-disabled={!complete}>
              <Link href={complete ? `/dashboard/assistant?q=${query}` : "#"} onClick={(e) => !complete && e.preventDefault()}>
                <Bot /> {p.sendAssistant}
              </Link>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
