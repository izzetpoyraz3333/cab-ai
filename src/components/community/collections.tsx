"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, FolderPlus, Lock, Globe2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { createCollection, deleteCollection, loadCollectionsFor, setCollectionItem, updateCollection } from "@/lib/actions/community";

type Row = { id: string; title: string; is_public: boolean; item_count: number; contains: boolean };

/** "Save" → pick one or more of your collections, or create one on the spot. */
export function SaveToCollectionButton({ targetType, targetId, signedIn, next }: { targetType: "prompt" | "post"; targetId: string; signedIn: boolean; next: string }) {
  const { t, fmt } = useI18n();
  const k = t.collections;
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [title, setTitle] = useState("");
  const [pending, startTransition] = useTransition();

  if (!signedIn) {
    return (
      <Button asChild size="sm" variant="secondary">
        <Link href={`/login?next=${encodeURIComponent(next)}`}>
          <Bookmark /> {k.save}
        </Link>
      </Button>
    );
  }

  function load() {
    startTransition(async () => setRows(await loadCollectionsFor(targetType, targetId)));
  }

  function toggle(row: Row) {
    startTransition(async () => {
      const result = await setCollectionItem(row.id, targetType, targetId, !row.contains);
      if (!result.ok) return void toast.error(result.error);
      setRows((list) => list?.map((r) => (r.id === row.id ? { ...r, contains: result.data.added, item_count: r.item_count + (result.data.added ? 1 : -1) } : r)) ?? null);
      toast.success(result.data.added ? fmt(k.addedTo, { title: row.title }) : fmt(k.removedFrom, { title: row.title }));
    });
  }

  function create(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    startTransition(async () => {
      const created = await createCollection({ title, isPublic: false });
      if (!created.ok) return void toast.error(created.error);
      const added = await setCollectionItem(created.data.id, targetType, targetId, true);
      if (!added.ok) return void toast.error(added.error);
      setTitle("");
      setRows(await loadCollectionsFor(targetType, targetId));
      toast.success(fmt(k.addedTo, { title }));
    });
  }

  const saved = rows?.some((r) => r.contains) ?? false;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) load();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary">
          <Bookmark className={saved ? "fill-current" : undefined} /> {k.save}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{k.saveTitle}</DialogTitle>
          <DialogDescription>{k.saveBody}</DialogDescription>
        </DialogHeader>
        {rows === null ? (
          <p className="text-sm text-subtle">{t.common.loading}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted">{k.noneYet}</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {rows.map((r) => (
              <li key={r.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-hover">
                  <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={r.contains} disabled={pending} onChange={() => toggle(r)} />
                  <span className="min-w-0 flex-1 truncate text-sm">{r.title}</span>
                  <span className="flex items-center gap-1 text-xs text-subtle">
                    {r.is_public ? <Globe2 className="size-3.5" aria-label={k.public} /> : <Lock className="size-3.5" aria-label={k.private} />}
                    {r.item_count}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={create} className="flex items-end gap-2 border-t border-border pt-4">
          <Field label={k.newCollection} htmlFor={`new-collection-${targetId}`} className="flex-1">
            <Input id={`new-collection-${targetId}`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={k.titlePlaceholder} />
          </Field>
          <Button type="submit" size="md" disabled={!title.trim() || pending}>
            <FolderPlus /> {k.create}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Create (no `collection`) or edit a collection. */
export function CollectionEditor({ collection }: { collection?: { id: string; title: string; description: string | null; is_public: boolean } }) {
  const { t } = useI18n();
  const k = t.collections;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(collection?.title ?? "");
  const [description, setDescription] = useState(collection?.description ?? "");
  const [isPublic, setIsPublic] = useState(collection?.is_public ?? false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const input = { title, description, isPublic };
      const result = collection ? await updateCollection(collection.id, input) : await createCollection(input);
      if (!result.ok) return void toast.error(result.error);
      setOpen(false);
      toast.success(k.saved);
      if (!collection && result.data && typeof result.data === "object" && "id" in result.data) router.push(`/community/collections/${result.data.id}`);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {collection ? (
          <Button size="sm" variant="secondary">
            <Pencil /> {k.edit}
          </Button>
        ) : (
          <Button>
            <FolderPlus /> {k.newCollection}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{collection ? k.edit : k.newCollection}</DialogTitle>
          <DialogDescription>{k.editorBody}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label={k.titleLabel} htmlFor="collection-title">
            <Input id="collection-title" value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} placeholder={k.titlePlaceholder} />
          </Field>
          <Field label={k.descriptionLabel} htmlFor="collection-description" optional>
            <Textarea id="collection-description" rows={3} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            {k.makePublic}
          </label>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" loading={pending} disabled={!title.trim()}>
              {k.saveCollection}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteCollectionButton({ id }: { id: string }) {
  const { t } = useI18n();
  const k = t.collections;
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 /> {k.delete}
        </Button>
      }
      title={k.deleteTitle}
      description={k.deleteBody}
      confirmLabel={k.delete}
      destructive
      onConfirm={async () => {
        const result = await deleteCollection(id);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success(k.deleted);
        router.push("/dashboard/collections");
      }}
    />
  );
}
