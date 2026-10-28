"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useI18n } from "@/i18n/client";
import { deleteProject, setProjectArchived } from "@/lib/actions/workspace";

export function ProjectActions({ projectId, archived }: { projectId: string; archived: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const p = t.projects;
  const [pending, startTransition] = useTransition();

  function toggleArchive() {
    startTransition(async () => {
      const result = await setProjectArchived(projectId, !archived);
      if (!result.ok) return void toast.error(result.error);
      toast.success(archived ? p.restoredToast : p.archivedToast);
    });
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={toggleArchive} loading={pending}>
        {archived ? <ArchiveRestore /> : <Archive />}
        {archived ? p.restore : p.archive}
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 /> {t.common.delete}
          </Button>
        }
        title={p.deleteTitle}
        description={p.deleteBody}
        confirmLabel={p.deleteConfirm}
        destructive
        onConfirm={async () => {
          const result = await deleteProject(projectId);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success(p.deleted);
          router.push("/dashboard/projects");
        }}
      />
    </>
  );
}
