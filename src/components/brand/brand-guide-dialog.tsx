"use client";

import { useState, useTransition } from "react";
import { BookOpen, ExternalLink, Link2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { createBrandGuide, loadBrandGuide, revokeBrandGuide, type BrandGuideState } from "@/lib/actions/brand-guide";

/** Create, copy or revoke the public brand guide link of a brand. */
export function BrandGuideButton({ brandId }: { brandId: string }) {
  const { t, fmt } = useI18n();
  const g = t.brandGuide;
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<BrandGuideState | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const url = link ? `${window.location.origin}/brand-guide/${link.token}` : "";

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    startTransition(async () => {
      const r = await loadBrandGuide(brandId);
      if (!r.ok) return void toast.error(r.error);
      setLink(r.data);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <BookOpen /> {g.button}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{g.title}</DialogTitle>
          <DialogDescription>{g.body}</DialogDescription>
        </DialogHeader>
        {link === undefined ? (
          <p className="text-sm text-subtle">{t.common.loading}</p>
        ) : link ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label={g.url} onFocus={(e) => e.currentTarget.select()} />
              <CopyButton value={url} label={g.copy} variant="secondary" />
            </div>
            <p className="text-xs text-subtle">{fmt(t.shareLink.views, { n: link.views })}</p>
          </div>
        ) : (
          <p className="text-sm text-muted">{g.none}</p>
        )}
        <DialogFooter>
          {link ? (
            <>
              <Button
                variant="ghost"
                className="text-danger hover:bg-danger-soft hover:text-danger"
                loading={pending}
                onClick={() =>
                  startTransition(async () => {
                    const r = await revokeBrandGuide(brandId);
                    if (!r.ok) return void toast.error(r.error);
                    setLink(null);
                    toast.success(t.shareLink.revoked);
                  })
                }
              >
                <Trash2 /> {t.shareLink.revoke}
              </Button>
              <Button asChild>
                <a href={url} target="_blank" rel="noopener">
                  <ExternalLink /> {t.shareLink.open}
                </a>
              </Button>
            </>
          ) : (
            <Button
              loading={pending}
              disabled={link === undefined}
              onClick={() =>
                startTransition(async () => {
                  const r = await createBrandGuide(brandId);
                  if (!r.ok) return void toast.error(r.error);
                  setLink(r.data);
                  toast.success(t.shareLink.created);
                })
              }
            >
              <Link2 /> {t.shareLink.create}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
