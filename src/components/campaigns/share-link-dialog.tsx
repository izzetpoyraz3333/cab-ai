"use client";

import { useState, useTransition } from "react";
import { ExternalLink, Link2, Presentation, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { createShareLink, loadShareLink, revokeShareLink, type ShareLinkState } from "@/lib/actions/share";

/** Create, copy or revoke the read-only presentation link of a campaign. */
export function ShareLinkButton({ assetId }: { assetId: string }) {
  const { t, fmt } = useI18n();
  const s = t.shareLink;
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<ShareLinkState | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const url = link ? `${window.location.origin}/share/${link.token}` : "";

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    startTransition(async () => {
      const r = await loadShareLink(assetId);
      if (!r.ok) return void toast.error(r.error);
      setLink(r.data);
    });
  }

  const run = (fn: () => Promise<void>) => startTransition(fn);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <Presentation /> {s.button}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{s.title}</DialogTitle>
          <DialogDescription>{s.body}</DialogDescription>
        </DialogHeader>
        {link === undefined ? (
          <p className="text-sm text-subtle">{t.common.loading}</p>
        ) : link ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label={s.url} onFocus={(e) => e.currentTarget.select()} />
              <CopyButton value={url} label={s.copy} variant="secondary" />
            </div>
            <p className="text-xs text-subtle">
              {fmt(s.views, { n: link.views })} · {fmt(t.feedback.commentCount, { n: link.comments })}
            </p>
            {link.approvedBy.length > 0 && (
              <p className="rounded-lg bg-success-soft px-3 py-2 text-xs text-success" role="status">
                {fmt(t.feedback.approvedBy, { names: link.approvedBy.join(", ") })}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">{s.none}</p>
        )}
        <DialogFooter>
          {link ? (
            <>
              <Button
                variant="ghost"
                className="text-danger hover:bg-danger-soft hover:text-danger"
                loading={pending}
                onClick={() =>
                  run(async () => {
                    const r = await revokeShareLink(assetId);
                    if (!r.ok) return void toast.error(r.error);
                    setLink(null);
                    toast.success(s.revoked);
                  })
                }
              >
                <Trash2 /> {s.revoke}
              </Button>
              <Button asChild>
                <a href={url} target="_blank" rel="noopener">
                  <ExternalLink /> {s.open}
                </a>
              </Button>
            </>
          ) : (
            <Button
              loading={pending}
              disabled={link === undefined}
              onClick={() =>
                run(async () => {
                  const r = await createShareLink(assetId);
                  if (!r.ok) return void toast.error(r.error);
                  setLink(r.data);
                  toast.success(s.created);
                })
              }
            >
              <Link2 /> {s.create}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
