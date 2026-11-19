"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, MessageSquareQuote, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { formatDateTime } from "@/i18n/format";
import { addShareFeedback } from "@/lib/actions/share";
import type { ShareFeedback } from "@/lib/data/share";

/*
 * Client feedback on a presentation link: comment on a slide or approve the campaign. No account
 * needed; the name is remembered in this browser only (localStorage) for the next comment.
 */

const NAME_KEY = "vyra-feedback-name";
const noop = () => () => {};
const readName = () => {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

export function ShareFeedbackPanel({ token, feedback, slides }: { token: string; feedback: ShareFeedback[]; slides: string[] }) {
  const { t, fmt, locale } = useI18n();
  const f = t.feedback;
  const router = useRouter();
  const storedName = useSyncExternalStore(noop, readName, () => "");
  const [name, setName] = useState<string | null>(null);
  const [slide, setSlide] = useState(1);
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();
  const currentName = name ?? storedName;
  const approvals = feedback.filter((x) => x.kind === "approval");
  const comments = feedback.filter((x) => x.kind === "comment");

  function send(kind: "comment" | "approval") {
    if (!currentName.trim()) return void toast.error(f.nameRequired);
    if (kind === "comment" && !body.trim()) return void toast.error(f.commentRequired);
    startTransition(async () => {
      const r = await addShareFeedback({ token, slide: kind === "approval" ? 1 : slide, kind, name: currentName, body: kind === "comment" ? body : "" });
      if (!r.ok) return void toast.error(r.error);
      try {
        window.localStorage.setItem(NAME_KEY, currentName.trim());
      } catch {
        /* storage blocked: nothing to remember */
      }
      setBody("");
      toast.success(kind === "approval" ? f.approvedToast : f.sentToast);
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="feedback-title" className="rounded-3xl border border-border bg-surface p-6 sm:p-10 print:hidden">
      <h2 id="feedback-title" className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <MessageSquareQuote className="size-5 text-accent-text" aria-hidden /> {f.title}
      </h2>
      <p className="mt-1 text-sm text-muted">{f.body}</p>

      {approvals.length > 0 && (
        <p className="mt-5 flex flex-wrap items-center gap-2 rounded-xl bg-success-soft p-3 text-sm text-success" role="status">
          <BadgeCheck className="size-4" aria-hidden /> {fmt(f.approvedBy, { names: [...new Set(approvals.map((a) => a.author_name))].join(", ") })}
        </p>
      )}

      {comments.length > 0 && (
        <ol className="mt-5 space-y-3" aria-label={f.commentsLabel}>
          {comments.map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-bg-subtle p-4">
              <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-subtle">
                <span className="font-medium text-text">{c.author_name}</span>
                <span>{fmt(f.onSlide, { n: c.slide, title: slides[c.slide - 1] ?? "" })}</span>
                <span>{formatDateTime(c.created_at, locale)}</span>
              </p>
              <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line">{c.body}</p>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Field label={f.name} htmlFor="fb-name">
          <Input id="fb-name" value={currentName} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
        </Field>
        <Field label={f.slide} htmlFor="fb-slide">
          <Select id="fb-slide" value={slide} onChange={(e) => setSlide(Number(e.target.value))}>
            {slides.map((s, i) => (
              <option key={i} value={i + 1}>
                {i + 1}. {s}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={f.comment} htmlFor="fb-body" className="mt-4">
        <Textarea id="fb-body" rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={f.placeholder} />
      </Field>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" loading={pending} onClick={() => send("comment")}>
          <Send /> {f.send}
        </Button>
        <Button loading={pending} onClick={() => send("approval")}>
          <BadgeCheck /> {f.approve}
        </Button>
      </div>
      <p className="mt-3 text-xs text-subtle">{f.privacy}</p>
    </section>
  );
}
