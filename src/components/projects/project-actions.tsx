"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteProject, setProjectArchived } from "@/lib/actions/workspace";

export function ProjectActions({ projectId, archived }: { projectId: string; archived: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function toggleArchive() {
    startTransition(async () => {
      const result = await setProjectArchived(projectId, !archived);
      if (!result.ok) return void toast.error(result.error);
      toast.success(archived ? "Project restored" : "Project archived");
    });
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={toggleArchive} loading={pending}>
        {archived ? <ArchiveRestore /> : <Archive />}
        {archived ? "Restore" : "Archive"}
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 /> Delete
          </Button>
        }
        title="Delete this project?"
        description="The project is permanently deleted. Its campaigns and generated content stay in your library. Consider archiving instead."
        confirmLabel="Delete project"
        destructive
        onConfirm={async () => {
          const result = await deleteProject(projectId);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Project deleted");
          router.push("/dashboard/projects");
        }}
      />
    </>
  );
}
