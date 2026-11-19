"use client";

import { useState, useTransition } from "react";
import { BarChart3, ExternalLink, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { createPoll, deletePoll, listPollsForAsset, setPollClosed, type PollSummary } from "@/lib/actions/polls";
import { PollBars, useLivePoll } from "./poll-results";

/** Create an A/B poll from a campaign's headlines, share it, and watch the votes come in. */
export function PollButton({ assetId, headlines }: { assetId: string; headlines: string[] }) {
  const { t } = useI18n();
  const p = t.polls;
  const [open, setOpen] = useState(false);
  const [polls, setPolls] = useState<PollSummary[] | null>(null);
  const [question, setQuestion] = useState(p.defaultQuestion);
  const [picked, setPicked] = useState<boolean[]>(() => headlines.map(() => true));
  const [pending, startTransition] = useTransition();

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    startTransition(async () => {
      const r = await listPollsForAsset(assetId);
      if (!r.ok) return void toast.error(r.error);
      setPolls(r.data);
    });
  }

  function create() {
    const options = headlines.filter((_, i) => picked[i]);
    startTransition(async () => {
      const r = await createPoll({ assetId, question, options });
      if (!r.ok) return void toast.error(r.error);
      setPolls((list) => [r.data, ...(list ?? [])]);
      toast.success(p.created);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <BarChart3 /> {p.button}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{p.title}</DialogTitle>
          <DialogDescription>{p.body}</DialogDescription>
        </DialogHeader>

        {polls?.map((poll) => (
          <PollManager
            key={poll.id}
            poll={poll}
            onChange={(next) => setPolls((list) => (list ?? []).map((x) => (x.id === poll.id ? next : x)))}
            onDelete={() => setPolls((list) => (list ?? []).filter((x) => x.id !== poll.id))}
          />
        ))}

        <div className="space-y-3 rounded-xl border border-border p-4">
          <p className="text-sm font-medium">{p.newPoll}</p>
          <Field label={p.question} htmlFor="poll-question">
            <Input id="poll-question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
          </Field>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs text-subtle">{p.options}</legend>
            {headlines.slice(0, 8).map((h, i) => (
              <label key={i} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 accent-[var(--accent)]"
                  checked={picked[i] ?? false}
                  onChange={(e) => setPicked((v) => v.map((x, j) => (j === i ? e.target.checked : x)))}
                />
                {h}
              </label>
            ))}
          </fieldset>
          <Button onClick={create} loading={pending} disabled={picked.filter(Boolean).length < 2 || !question.trim()}>
            <Plus /> {p.create}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PollManager({ poll, onChange, onDelete }: { poll: PollSummary; onChange: (p: PollSummary) => void; onDelete: () => void }) {
  const { t } = useI18n();
  const p = t.polls;
  const [live] = useLivePoll(poll.token, null);
  const [pending, startTransition] = useTransition();
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/poll/${poll.token}`;
  return (
    <div className="space-y-3 rounded-xl border border-accent/30 bg-accent/5 p-4" data-testid="poll-manager">
      <p className="text-sm font-medium">{poll.question}</p>
      <div className="flex gap-2">
        <Input readOnly value={url} aria-label={p.link} onFocus={(e) => e.currentTarget.select()} />
        <CopyButton value={url} label={p.copy} variant="secondary" />
      </div>
      {live && <PollBars poll={live} />}
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="secondary">
          <a href={url} target="_blank" rel="noopener">
            <ExternalLink /> {p.open}
          </a>
        </Button>
        <Button
          size="sm"
          variant="secondary"
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await setPollClosed(poll.id, !poll.closed);
              if (!r.ok) return void toast.error(r.error);
              onChange({ ...poll, closed: !poll.closed });
            })
          }
        >
          {poll.closed ? <LockOpen /> : <Lock />} {poll.closed ? p.reopen : p.close}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-danger hover:bg-danger-soft hover:text-danger"
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await deletePoll(poll.id);
              if (!r.ok) return void toast.error(r.error);
              onDelete();
            })
          }
        >
          <Trash2 /> {p.delete}
        </Button>
      </div>
    </div>
  );
}
